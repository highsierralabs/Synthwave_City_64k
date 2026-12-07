// Owner: T01 (ported unchanged from the design phase's .tmp/perf-baseline/glwrap.js). Test-only: injected
// by tools/ref/measure as an init script; never shipped.
// Generic WebGL2 instrumentation, injected as an init script before any page code runs.
// Knows nothing about three.js. Configure with window.__GLW_CFG (set just before this file):
//   { gpuTimer: true }      time every framebuffer segment with EXT_disjoint_timer_query_webgl2
//   { overdraw: true, noDepth: false }  rewrite every fragment shader to add a constant per fragment
//                           (opaque draws to R, blended draws to G) with forced additive blending
// Frames are delimited by requestAnimationFrame timestamps (all callbacks of one display frame share
// one timestamp). A "segment" is the run of GL commands between two draw-framebuffer binds.
(() => {
  if (window.__glw) return;
  const CFG = window.__GLW_CFG || {};
  const P = WebGL2RenderingContext.prototype;
  const orig = {};
  for (const k of Object.getOwnPropertyNames(P)) {
    const d = Object.getOwnPropertyDescriptor(P, k);
    if (d && typeof d.value === 'function') orig[k] = d.value;
  }
  const FB = 0x8d40, READ_FB = 0x8ca8, DRAW_FB = 0x8ca9, BLEND = 0x0be2, DEPTH_TEST = 0x0b71;
  const FMT = {
    0x8058: 'RGBA8', 0x881a: 'RGBA16F', 0x8814: 'RGBA32F', 0x81a6: 'DEPTH24', 0x88f0: 'DEPTH24_STENCIL8',
    0x8cac: 'DEPTH32F', 0x8cad: 'DEPTH32F_STENCIL8', 0x81a5: 'DEPTH16', 0x8c43: 'SRGB8_A8', 0x1908: 'RGBA', 0x1907: 'RGB',
    0x8051: 'RGB8', 0x822f: 'RG16F', 0x822d: 'R16F', 0x8c3a: 'R11G11B10F', 0x8d48: 'STENCIL8', 0x1902: 'DEPTH',
    0x84f9: 'DEPTH_STENCIL', 0x8229: 'R8', 0x822b: 'RG8', 0x881b: 'RGB16F', 0x8815: 'RGB32F', 0x822e: 'R32F', 0x8230: 'RG32F',
    0x1903: 'RED', 0x8227: 'RG', 0x1909: 'LUMINANCE', 0x190a: 'LUMINANCE_ALPHA', 0x1906: 'ALPHA',
  };
  const TYPE = { 0x1401: 'u8', 0x140b: 'f16', 0x1406: 'f32', 0x8d61: 'f16', 0x1405: 'u32', 0x1403: 'u16', 0x84fa: 'u24_8' };
  const BPP = { RGBA8: 4, RGBA16F: 8, RGBA32F: 16, DEPTH24: 4, DEPTH24_STENCIL8: 4, DEPTH32F: 4, DEPTH16: 2, SRGB8_A8: 4,
    RGB8: 3, RG16F: 4, R16F: 2, R11G11B10F: 4, STENCIL8: 1, R8: 1, RG8: 2, RGB16F: 6, RGB32F: 12, R32F: 4, RG32F: 8 };
  const fmtName = (internal, type) => {
    const n = FMT[internal] || ('0x' + internal.toString(16));
    if ((n === 'RGBA' || n === 'RGB' || n === 'RED' || n === 'RG' || n === 'DEPTH' || n === 'DEPTH_STENCIL') && type !== undefined) return n + '/' + (TYPE[type] || type);
    return n;
  };
  const unsizedBpp = (fmt, type) => {
    const ch = { 0x1908: 4, 0x1907: 3, 0x1903: 1, 0x8227: 2, 0x1909: 1, 0x190a: 2, 0x1906: 1, 0x1902: 1, 0x84f9: 1 }[fmt] || 4;
    const b = { 0x1401: 1, 0x140b: 2, 0x8d61: 2, 0x1406: 4, 0x1405: 4, 0x1403: 2, 0x84fa: 4 }[type] || 1;
    return ch * b;
  };

  // ---------------- frame records
  const G = {
    cfg: CFG, frames: [], maxFrames: 30000, drawFrames: 0, ctxAttrs: [], canvasSize: null,
    passes: null, passesArmed: false, gpuFrames: [], gpuAvailable: null, overdrawResult: null, overdrawArmed: false,
    firstDrawCanvasMs: null, firstDrawMs: null, programsCreated: 0, shadersCompiled: 0, live: { textures: 0, buffers: 0, fbs: 0, rbs: 0, programs: 0 },
  };
  let frameNo = 0;
  let F = null;
  const newFrame = (ts) => ({
    ts, draws: 0, inst: 0, tris: 0, prims: 0, fbBinds: 0, useProgram: 0, programs: 0, uniform: 0,
    bufSub: 0, bufSubBytes: 0, bufData: 0, bufDataBytes: 0, texSub: 0, texSubBytes: 0, texImg: 0, texImgBytes: 0,
    bindTex: 0, mips: 0, clears: 0, blits: 0, segments: 0, dbw: 0, dbh: 0,
  });
  F = newFrame(0);
  let lastTs = -1;
  const closeFrame = () => {
    if (F.draws > 0) G.drawFrames++;
    G.frames.push(F);
    if (G.frames.length > G.maxFrames) G.frames.splice(0, G.frames.length - G.maxFrames);
  };

  // ---------------- state tracking
  let activeUnit = 0;
  const bound = new Map(); // `${unit}:${target}` -> texture
  let boundRb = null;
  let drawFb = null, readFb = null;
  let curProg = null;
  let fbCounter = 0;
  const fbId = (fb) => (fb ? (fb.__glwId || (fb.__glwId = ++fbCounter)) : 0);
  const texTarget = (t) => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t);
  const attachInfo = (fb) => {
    if (!fb) return { label: 'canvas', color: 'canvas', w: G.canvasSize ? G.canvasSize[0] : 0, h: G.canvasSize ? G.canvasSize[1] : 0, samples: 0, depth: 'canvas' };
    const a = fb.__glwAtt || {};
    const c = a[0x8ce0];
    const d = a[0x8d00] || a[0x821a];
    const desc = (x) => {
      if (!x || !x.obj || !x.obj.__glw) return x ? '?' : '-';
      const m = x.obj.__glw;
      return m.fmt + (m.samples ? 'x' + m.samples + 'msaa' : '') + (x.kind === 'rb' ? '(rb)' : '');
    };
    const cm = c && c.obj && c.obj.__glw;
    const lvl = c ? c.level || 0 : 0;
    const colors = Object.keys(a).filter((k) => k >= 0x8ce0 && k <= 0x8cef).length;
    return {
      label: 'fb' + fbId(fb), color: desc(c), depth: desc(d), colors,
      w: cm ? Math.max(1, cm.w >> lvl) : 0, h: cm ? Math.max(1, cm.h >> lvl) : 0, samples: cm ? cm.samples || 0 : 0, level: lvl,
      colorFmt: cm ? cm.fmt : null, colorInternal: cm ? cm.internal : null, colorKind: c ? c.kind : null, colorObj: c ? c.obj : null,
    };
  };

  // ---------------- segments (passes), GPU timer
  let seg = null;
  let ext = null;
  let gpuGl = null;
  const pending = [];
  const qpool = [];
  let curQuery = null;
  let lastGl = null;
  const segStart = (gl) => {
    lastGl = gl;
    seg = { fb: drawFb, id: fbId(drawFb), draws: 0, tris: 0, inst: 0, clears: 0, blits: 0, vp: null, frame: frameNo };
    F.segments++;
    if (G.passesArmed === frameNo) {
      const ai = attachInfo(drawFb);
      seg.info = ai;
      G.passes.push(seg);
    }
    if (CFG.gpuTimer && ext) {
      const q = qpool.pop() || orig.createQuery.call(gl);
      orig.beginQuery.call(gl, ext.TIME_ELAPSED_EXT, q);
      curQuery = { q, seg, frame: frameNo };
    }
    if (CFG.overdraw && G.overdrawArmed === frameNo && drawFb !== null) odClear(gl);
  };
  const segEnd = (gl) => {
    if (!seg) return;
    if (curQuery) {
      orig.endQuery.call(gl, ext.TIME_ELAPSED_EXT);
      pending.push(curQuery);
      curQuery = null;
    }
    if (CFG.overdraw && G.overdrawArmed === frameNo && seg.draws > 0) odRead(gl, seg);
    seg = null;
  };
  const ensureSeg = (gl) => {
    if (!seg) segStart(gl);
  };
  const pollQueries = () => {
    if (!ext || !gpuGl || !pending.length) return;
    const gl = gpuGl;
    const disjoint = orig.getParameter.call(gl, ext.GPU_DISJOINT_EXT);
    while (pending.length) {
      const p = pending[0];
      if (!orig.getQueryParameter.call(gl, p.q, 0x8867 /* QUERY_RESULT_AVAILABLE */)) break;
      pending.shift();
      const ns = orig.getQueryParameter.call(gl, p.q, 0x8866 /* QUERY_RESULT */);
      qpool.push(p.q);
      if (disjoint) continue;
      let fr = G.gpuFrames[G.gpuFrames.length - 1];
      if (!fr || fr.frame !== p.frame) {
        fr = { frame: p.frame, segs: [] };
        G.gpuFrames.push(fr);
        if (G.gpuFrames.length > 3000) G.gpuFrames.shift();
      }
      const s = p.seg;
      const ai = attachInfo(s.fb);
      fr.segs.push({ id: s.id, label: ai.label, w: ai.w, h: ai.h, color: ai.color, draws: s.draws, tris: s.tris, clears: s.clears, blits: s.blits, mips: s.mips || 0, ms: ns / 1e6 });
    }
  };

  // ---------------- overdraw mode
  const odLoc = new WeakMap();
  let odBlendOn = false;
  let odDepthOn = false;
  const odSegs = [];
  const odClear = (gl) => {
    const cc = orig.getParameter.call(gl, 0x0c22);
    orig.clearColor.call(gl, 0, 0, 0, 0);
    orig.clear.call(gl, 0x4000);
    orig.clearColor.call(gl, cc[0], cc[1], cc[2], cc[3]);
  };
  // A colour format name (fmtName) read back as floats.
  // Every sized float format's name ends in F (RGBA16F, R11G11B10F, ...); unsized ones carry the
  // type (RGBA/f16). R11G11B10F was missed before 2026-12-06 and read back with GL error 1282.
  const isFloatColor = (color) => /F$|f16|f32/.test(color);
  const odRead = (gl, s) => {
    const ai = attachInfo(s.fb);
    if (!s.fb) ai.w = gl.drawingBufferWidth, ai.h = gl.drawingBufferHeight;
    const w = ai.w, h = ai.h;
    if (!w || !h) return;
    const isFloat = isFloatColor(ai.color);
    const prevRead = readFb;
    let src = s.fb;
    let tmpFb = null, tmpRb = null;
    if (ai.samples) {
      // Resolve a multisampled colour buffer into a single-sampled one of the same format first.
      tmpRb = orig.createRenderbuffer.call(gl);
      orig.bindRenderbuffer.call(gl, 0x8d41, tmpRb);
      orig.renderbufferStorage.call(gl, 0x8d41, ai.colorInternal, w, h);
      tmpFb = orig.createFramebuffer.call(gl);
      orig.bindFramebuffer.call(gl, DRAW_FB, tmpFb);
      orig.framebufferRenderbuffer.call(gl, DRAW_FB, 0x8ce0, 0x8d41, tmpRb);
      orig.bindFramebuffer.call(gl, READ_FB, s.fb);
      orig.blitFramebuffer.call(gl, 0, 0, w, h, 0, 0, w, h, 0x4000, 0x2600);
      orig.bindFramebuffer.call(gl, DRAW_FB, drawFb);
      orig.bindRenderbuffer.call(gl, 0x8d41, boundRb);
      src = tmpFb;
    }
    const errBefore = orig.getError.call(gl);
    orig.bindFramebuffer.call(gl, READ_FB, src);
    let r = null, g = null;
    const n = w * h;
    if (isFloat) {
      const buf = new Float32Array(n * 4);
      orig.readPixels.call(gl, 0, 0, w, h, 0x1908, 0x1406, buf);
      r = new Float32Array(n); g = new Float32Array(n);
      for (let i = 0; i < n; i++) { r[i] = buf[i * 4]; g[i] = buf[i * 4 + 1]; }
    } else {
      const buf = new Uint8Array(n * 4);
      orig.readPixels.call(gl, 0, 0, w, h, 0x1908, 0x1401, buf);
      r = new Float32Array(n); g = new Float32Array(n);
      for (let i = 0; i < n; i++) { r[i] = buf[i * 4]; g[i] = buf[i * 4 + 1]; }
    }
    const err = orig.getError.call(gl);
    orig.bindFramebuffer.call(gl, READ_FB, prevRead);
    if (tmpFb) { orig.deleteFramebuffer.call(gl, tmpFb); orig.deleteRenderbuffer.call(gl, tmpRb); }
    const summ = (a) => {
      const sorted = Float32Array.from(a).sort();
      let sum = 0, cov = 0;
      for (let i = 0; i < n; i++) { sum += a[i]; if (a[i] > 0.5) cov++; }
      const q = (p) => sorted[Math.min(n - 1, Math.floor(n * p))];
      return { mean: sum / n, meanCovered: cov ? sum / cov : 0, covered: cov / n, p50: q(0.5), p90: q(0.9), p99: q(0.99), max: sorted[n - 1] };
    };
    // A small false-colour picture: red = opaque fragments, green = blended, 8 per full step.
    const cw = Math.min(256, w), ch = Math.round(h * cw / w);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const c2 = cv.getContext('2d');
    const img = c2.createImageData(cw, ch);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const sx = Math.floor(x * w / cw), sy = h - 1 - Math.floor(y * h / ch);
      const i = sy * w + sx, o = (y * cw + x) * 4;
      img.data[o] = Math.min(255, r[i] * 32); img.data[o + 1] = Math.min(255, g[i] * 16); img.data[o + 2] = 0; img.data[o + 3] = 255;
    }
    c2.putImageData(img, 0, 0);
    odSegs.push({ label: ai.label, w, h, color: ai.color, draws: s.draws, tris: s.tris, glError: err, errBefore, opaque: summ(r), blended: summ(g), png: cv.toDataURL('image/png') });
  };
  const odRewrite = (src) => {
    const outRe = /\bout\s+(?:(?:highp|mediump|lowp)\s+)?vec4\s+(\w+)\s*;/;
    const m = outRe.exec(src);
    let name, body;
    if (m) {
      name = m[1];
      const at = m.index + m[0].length;
      body = src.slice(0, at) + '\nuniform mediump vec2 glwOd;\n' + src.slice(at);
    } else if (/gl_FragColor|gl_FragData/.test(src)) {
      name = /gl_FragData/.test(src) ? 'gl_FragData[0]' : 'gl_FragColor';
      const lines = src.split('\n');
      const i = lines[0].startsWith('#version') ? 1 : 0;
      lines.splice(i, 0, 'uniform mediump vec2 glwOd;');
      body = lines.join('\n');
    } else return src;
    // Every main is renamed: one source may hold several under #ifdefs (src/ground/lamp.glsl has
    // three), and the one the preprocessor keeps need not be the first.
    const mainRe = /\bvoid\s+main\s*\(\s*(?:void)?\s*\)/g;
    if (!mainRe.test(body)) return src;
    body = body.replace(mainRe, 'void glwOdMain()');
    return body + `\nvoid main() { glwOdMain(); ${name} = vec4(glwOd, 0.0, 1.0); }\n`;
  };
  const odBeforeDraw = (gl) => {
    if (!curProg) return;
    let loc = odLoc.get(curProg);
    if (loc === undefined) { loc = orig.getUniformLocation.call(gl, curProg, 'glwOd'); odLoc.set(curProg, loc); }
    orig.enable.call(gl, BLEND);
    orig.blendEquation.call(gl, 0x8006);
    orig.blendFunc.call(gl, 1, 1);
    if (CFG.noDepth) orig.disable.call(gl, DEPTH_TEST);
    if (loc) {
      const ai = attachInfo(drawFb);
      const inc = isFloatColor(ai.color) ? 1 : 1 / 255;
      orig.uniform2f.call(gl, loc, odBlendOn ? 0 : inc, odBlendOn ? inc : 0);
    }
  };

  // ---------------- wrappers
  const wrap = (name, fn) => {
    if (!orig[name]) return;
    Object.defineProperty(P, name, { value: fn, writable: true, configurable: true, enumerable: true });
  };
  const triCount = (mode, count) => (mode === 4 ? count / 3 : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0);
  const onDraw = (gl, mode, count, inst) => {
    ensureSeg(gl);
    if (!gpuGl && CFG.gpuTimer) {
      gpuGl = gl;
      ext = orig.getExtension.call(gl, 'EXT_disjoint_timer_query_webgl2');
      G.gpuAvailable = !!ext;
    }
    const t = triCount(mode, count) * inst;
    F.draws++; F.inst += inst; F.tris += t; if (mode < 4) F.prims += count * inst;
    seg.draws++; seg.tris += t; seg.inst += inst;
    if (!drawFb) {
      F.dbw = gl.drawingBufferWidth; F.dbh = gl.drawingBufferHeight; G.canvasSize = [F.dbw, F.dbh];
      if (G.firstDrawCanvasMs === null) G.firstDrawCanvasMs = performance.now();
    }
    if (G.firstDrawMs === null) G.firstDrawMs = performance.now();
    if (CFG.overdraw) odBeforeDraw(gl);
  };
  wrap('drawArrays', function (mode, first, count) { onDraw(this, mode, count, 1); return orig.drawArrays.apply(this, arguments); });
  wrap('drawElements', function (mode, count) { onDraw(this, mode, count, 1); return orig.drawElements.apply(this, arguments); });
  wrap('drawRangeElements', function (mode, s, e, count) { onDraw(this, mode, count, 1); return orig.drawRangeElements.apply(this, arguments); });
  wrap('drawArraysInstanced', function (mode, first, count, n) { onDraw(this, mode, count, n); return orig.drawArraysInstanced.apply(this, arguments); });
  wrap('drawElementsInstanced', function (mode, count, type, off, n) { onDraw(this, mode, count, n); return orig.drawElementsInstanced.apply(this, arguments); });
  wrap('clear', function () { ensureSeg(this); F.clears++; seg.clears++; return orig.clear.apply(this, arguments); });
  wrap('blitFramebuffer', function () { ensureSeg(this); F.blits++; seg.blits++; return orig.blitFramebuffer.apply(this, arguments); });
  wrap('bindFramebuffer', function (target, fb) {
    if (target === FB || target === DRAW_FB) {
      F.fbBinds++;
      segEnd(this);
      drawFb = fb;
      if (target === FB) readFb = fb;
      const r = orig.bindFramebuffer.apply(this, arguments);
      segStart(this);
      return r;
    }
    readFb = fb;
    return orig.bindFramebuffer.apply(this, arguments);
  });
  wrap('viewport', function (x, y, w, h) { if (seg) seg.vp = [w, h]; return orig.viewport.apply(this, arguments); });
  wrap('useProgram', function (p) {
    F.useProgram++;
    curProg = p;
    if (p && p.__glwF !== frameNo) { p.__glwF = frameNo; F.programs++; }
    return orig.useProgram.apply(this, arguments);
  });
  for (const k of Object.keys(orig)) {
    if (/^uniform(Matrix)?[1-4]/.test(k)) {
      const o = orig[k];
      wrap(k, function () { F.uniform++; return o.apply(this, arguments); });
    }
  }
  const bytesOf = (data, off, len) => {
    if (!data || typeof data !== 'object') return 0;
    const bpe = data.BYTES_PER_ELEMENT || 1;
    if (len) return len * bpe;
    return Math.max(0, (data.byteLength || 0) - (off || 0) * bpe);
  };
  wrap('bufferSubData', function (t, dst, data, off, len) { F.bufSub++; F.bufSubBytes += bytesOf(data, off, len); return orig.bufferSubData.apply(this, arguments); });
  wrap('bufferData', function (t, d, u, off, len) { F.bufData++; F.bufDataBytes += typeof d === 'number' ? d : bytesOf(d, off, len); return orig.bufferData.apply(this, arguments); });
  const srcSize = (s) => (s && typeof s === 'object' ? [s.width || s.videoWidth || s.displayWidth || 0, s.height || s.videoHeight || s.displayHeight || 0] : [0, 0]);
  wrap('texSubImage2D', function (t, l, x, y, a4, a5, a6, a7) {
    F.texSub++;
    if (arguments.length === 7) { const [w, h] = srcSize(arguments[6]); F.texSubBytes += w * h * unsizedBpp(a4, a5); }
    else F.texSubBytes += a4 * a5 * unsizedBpp(a6, a7);
    return orig.texSubImage2D.apply(this, arguments);
  });
  wrap('texSubImage3D', function (t, l, x, y, z, w, h, d, f, ty) { F.texSub++; F.texSubBytes += w * h * d * unsizedBpp(f, ty); return orig.texSubImage3D.apply(this, arguments); });
  wrap('generateMipmap', function () { ensureSeg(this); F.mips++; seg.mips = (seg.mips || 0) + 1; return orig.generateMipmap.apply(this, arguments); });
  wrap('activeTexture', function (u) { activeUnit = u; return orig.activeTexture.apply(this, arguments); });
  wrap('bindTexture', function (t, tex) { F.bindTex++; bound.set(activeUnit + ':' + texTarget(t), tex); return orig.bindTexture.apply(this, arguments); });
  const meta = (tex, m) => { if (tex) tex.__glw = m; };
  wrap('texStorage2D', function (t, levels, internal, w, h) {
    meta(bound.get(activeUnit + ':' + texTarget(t)), { fmt: fmtName(internal), internal, w, h, levels, samples: 0 });
    F.texImg++; F.texImgBytes += w * h * (BPP[FMT[internal]] || 4);
    return orig.texStorage2D.apply(this, arguments);
  });
  wrap('texStorage3D', function (t, levels, internal, w, h, d) {
    meta(bound.get(activeUnit + ':' + texTarget(t)), { fmt: fmtName(internal), internal, w, h, d, levels, samples: 0 });
    F.texImg++; F.texImgBytes += w * h * d * (BPP[FMT[internal]] || 4);
    return orig.texStorage3D.apply(this, arguments);
  });
  wrap('texImage2D', function (t, level, internal, a3, a4, a5, a6, a7) {
    F.texImg++;
    let w = 0, h = 0, type;
    if (arguments.length === 6) { [w, h] = srcSize(arguments[5]); type = a4; }
    else { w = a3; h = a4; type = a7; }
    F.texImgBytes += w * h * (BPP[FMT[internal]] || unsizedBpp(arguments.length === 6 ? a3 : a6, type));
    if (level === 0) meta(bound.get(activeUnit + ':' + texTarget(t)), { fmt: fmtName(internal, type), internal, w, h, samples: 0 });
    return orig.texImage2D.apply(this, arguments);
  });
  wrap('texImage3D', function (t, level, internal, w, h, d, b, f, ty) {
    F.texImg++; F.texImgBytes += w * h * d * (BPP[FMT[internal]] || unsizedBpp(f, ty));
    if (level === 0) meta(bound.get(activeUnit + ':' + texTarget(t)), { fmt: fmtName(internal, ty), internal, w, h, d, samples: 0 });
    return orig.texImage3D.apply(this, arguments);
  });
  wrap('bindRenderbuffer', function (t, rb) { boundRb = rb; return orig.bindRenderbuffer.apply(this, arguments); });
  wrap('renderbufferStorage', function (t, internal, w, h) { meta(boundRb, { fmt: fmtName(internal), internal, w, h, samples: 0 }); return orig.renderbufferStorage.apply(this, arguments); });
  wrap('renderbufferStorageMultisample', function (t, s, internal, w, h) { meta(boundRb, { fmt: fmtName(internal), internal, w, h, samples: s }); return orig.renderbufferStorageMultisample.apply(this, arguments); });
  const curFbFor = (target) => (target === READ_FB ? readFb : drawFb);
  wrap('framebufferTexture2D', function (target, att, tt, tex, level) {
    const fb = curFbFor(target);
    if (fb) { (fb.__glwAtt ||= {})[att] = tex ? { kind: 'tex', obj: tex, level } : undefined; }
    return orig.framebufferTexture2D.apply(this, arguments);
  });
  wrap('framebufferTextureLayer', function (target, att, tex, level) {
    const fb = curFbFor(target);
    if (fb) { (fb.__glwAtt ||= {})[att] = tex ? { kind: 'tex', obj: tex, level } : undefined; }
    return orig.framebufferTextureLayer.apply(this, arguments);
  });
  wrap('framebufferRenderbuffer', function (target, att, rt, rb) {
    const fb = curFbFor(target);
    if (fb) { (fb.__glwAtt ||= {})[att] = rb ? { kind: 'rb', obj: rb, level: 0 } : undefined; }
    return orig.framebufferRenderbuffer.apply(this, arguments);
  });
  wrap('createShader', function (type) { const s = orig.createShader.apply(this, arguments); if (s) s.__glwType = type; return s; });
  wrap('shaderSource', function (sh, src) {
    if (CFG.overdraw && sh && sh.__glwType === 0x8b30) return orig.shaderSource.call(this, sh, odRewrite(src));
    return orig.shaderSource.apply(this, arguments);
  });
  wrap('compileShader', function () { G.shadersCompiled++; return orig.compileShader.apply(this, arguments); });
  wrap('linkProgram', function () { G.programsCreated++; return orig.linkProgram.apply(this, arguments); });
  for (const [c, d, key] of [['createTexture', 'deleteTexture', 'textures'], ['createBuffer', 'deleteBuffer', 'buffers'],
    ['createFramebuffer', 'deleteFramebuffer', 'fbs'], ['createRenderbuffer', 'deleteRenderbuffer', 'rbs'], ['createProgram', 'deleteProgram', 'programs']]) {
    const oc = orig[c], od = orig[d];
    wrap(c, function () { G.live[key]++; return oc.apply(this, arguments); });
    wrap(d, function (x) { if (x) G.live[key]--; return od.apply(this, arguments); });
  }
  if (CFG.overdraw) {
    wrap('enable', function (cap) { if (cap === BLEND) { odBlendOn = true; return; } if (cap === DEPTH_TEST) odDepthOn = true; return orig.enable.apply(this, arguments); });
    wrap('disable', function (cap) { if (cap === BLEND) { odBlendOn = false; return; } if (cap === DEPTH_TEST) odDepthOn = false; return orig.disable.apply(this, arguments); });
    for (const k of ['blendFunc', 'blendFuncSeparate', 'blendEquation', 'blendEquationSeparate']) wrap(k, function () {});
  }

  // Context attributes as requested.
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const ctx = gc.apply(this, arguments);
    if (ctx && /webgl/.test(type)) G.ctxAttrs.push({ type, attrs: attrs || null, canvas: [this.width, this.height] });
    return ctx;
  };

  // ---------------- frame boundaries from requestAnimationFrame
  const raf = window.requestAnimationFrame.bind(window);
  const onTick = (ts) => {
    if (ts !== lastTs) {
      if (lastTs >= 0) closeFrame();
      lastTs = ts;
      frameNo++;
      F = newFrame(ts);
      if (G.passesArmed === true) { G.passesArmed = frameNo; G.passes = []; }
      if (G.overdrawArmed === true) { G.overdrawArmed = frameNo; odSegs.length = 0; }
      if (typeof G.overdrawArmed === 'number' && G.overdrawArmed < frameNo) { G.overdrawResult = odSegs.slice(); G.overdrawArmed = false; }
      if (typeof G.passesArmed === 'number' && G.passesArmed < frameNo) G.passesArmed = false;
      pollQueries();
    }
  };
  window.requestAnimationFrame = function (cb) {
    return raf((ts) => {
      onTick(ts);
      try { return cb(ts); } finally { if (seg && lastGl) segEnd(lastGl); }
    });
  };
  // Our own tick keeps frame boundaries even when the page renders from somewhere else.
  const tick = (ts) => { onTick(ts); raf(tick); };
  raf(tick);

  // ---------------- API for scripts
  G.capturePasses = () => { G.passesArmed = true; G.passes = null; };
  G.passList = () => (G.passes || []).map((s) => {
    const i = s.info || {};
    return { label: i.label, color: i.color, depth: i.depth, colors: i.colors, w: i.w, h: i.h, samples: i.samples, level: i.level,
      vp: s.vp, draws: s.draws, inst: s.inst, tris: s.tris, clears: s.clears, blits: s.blits, mips: s.mips || 0 };
  });
  G.captureOverdraw = () => { G.overdrawArmed = true; G.overdrawResult = null; };
  // The two pure helpers of overdraw mode, for tests/ref/glwrap.test.mjs.
  G.isFloatColor = isFloatColor;
  G.odRewrite = odRewrite;
  G.since = (t0) => G.frames.filter((f) => f.ts >= t0);
  G.info = () => {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return { renderer: 'no webgl2' };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const out = {
      renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      timerQuery: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'),
      extensions: gl.getSupportedExtensions(),
    };
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return out;
  };
  window.__glw = G;
})();

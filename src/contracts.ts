// The contracts every module builds against (architecture.md section 4). Owner: T00. Frozen once
// T00 is done; change it only through a contract change request (AGENTS.md, "Deviations").
//
// Exports only const numbers, typed arrays and one packed string, so the minifier inlines or
// renames everything: never an object, an array of constants or an enum (AGENTS.md, "Writing for
// the packer"). The world values are the original's (`docs/original/picture.md` 2.2,
// `behaviour.md` 1.1); src/common.glsl mirrors the ones a shader needs and
// tests/contracts/contracts.test.ts keeps the two equal.

// Build flags: DEV is declared in src/glsl.d.ts and defined by the build (true in the harness and
// the tests, false in the shipped file, where `if (DEV) { ... }` disappears). The feature switches
// are in src/features.ts.

// ---- the world (one tile, wrapped; design 3.6) -----------------------------------------------------
/** Side of the repeating city tile, metres. */
export const TILE = 6400;
/** Side of one grid cell (block plus half a road on each side), metres. */
export const CELL = 160;
/** Cells per tile side, and grid lines per axis. */
export const CELLS = 40;
/** Every AVENUE_EVERY-th grid line (0, 4, 8, ...) is an avenue. */
export const AVENUE_EVERY = 4;
/** Street: centre line to building line, to curb; lane centres; sidewalk width. No median. */
export const ST_CORRIDOR = 12;
export const ST_ROAD = 8;
export const ST_LANE0 = 2;
export const ST_LANE1 = 6;
export const ST_SIDEWALK = 4;
/** Avenue: centre line to building line, to curb; lane centres; median half-width; sidewalk. */
export const AV_CORRIDOR = 20;
export const AV_ROAD = 14;
export const AV_LANE0 = 4;
export const AV_LANE1 = 8;
export const AV_LANE2 = 12;
export const AV_MEDIAN = 2;
export const AV_SIDEWALK = 6;
/** Sky lanes above avenues: altitudes along x, along z (never shared), lateral offset, max weave. */
export const SKY_X0 = 90;
export const SKY_X1 = 170;
export const SKY_X2 = 260;
export const SKY_X3 = 360;
export const SKY_Z0 = 130;
export const SKY_Z1 = 215;
export const SKY_Z2 = 310;
export const SKY_Z3 = 410;
export const SKY_OFFSET = 9;
export const SKY_WEAVE = 6;

// ---- time ----------------------------------------------------------------------------------------
/** Time wraps at this many seconds; every lane motion is periodic over it (design 3.6). */
export const LOOP = 4096;
/** The clock's tempo when no sound runs. LOOP * BPM0 / 60 = 7168 whole beats per loop. */
export const BPM0 = 105;
export const BEATS_PER_LOOP = 7168;
/** Longest step the clock takes in one frame, seconds. */
export const MAX_DT = 0.1;

// ---- the camera ----------------------------------------------------------------------------------
/** Near plane, metres. The projection has no far plane (depth reaches 1 at infinity, where the sky
 *  is); FAR is the distance beyond which nothing is modelled. */
export const NEAR = 1;
export const FAR = 14000;
/** Vertical field of view, degrees, when P_FOV is 0. */
export const FOV = 62;

// ---- P: the camera pose (the original's CameraPose) ----------------------------------------------
// Position in tile coordinates (need not be wrapped: the engine wraps it in place each frame).
// Yaw, then pitch, then roll, radians: forward = (-sin yaw cos pitch, sin pitch, -cos yaw cos pitch),
// so yaw 0 looks along -z, positive yaw turns left (towards -x), positive pitch looks up.
// Field of view vertical, in degrees. Whoever drives the camera writes P in an update.
export const P_X = 0;
export const P_Y = 1;
export const P_Z = 2;
export const P_YAW = 3;
export const P_PITCH = 4;
export const P_ROLL = 5;
export const P_FOV = 6;
export const P = new Float32Array(8);

// ---- S: the settings (the app writes them; engine, audio and camera read) ------------------------
// Float64 so a seed up to 4,294,967,295 is exact.
/** Mood 0 Sunset, 1 Midnight, 2 Miami. The engine eases towards it (setMood also writes it). */
export const S_MOOD = 0;
/** Detail tier 0 Low, 1 Medium, 2 High (setTier writes it). */
export const S_TIER = 1;
/** Frame-rate cap: 0 follows the display, 60 or 30 frames a second. */
export const S_CAP = 2;
/** Sound: 0 off (muted), 1 on. */
export const S_SOUND = 3;
/** Radio station, 0 .. STATIONS - 1, in dial order. The engine copies it into F[U_BEAT + 3]. */
export const S_STATION = 4;
/** Screen look: the CRT amount, 0 or 0.7 in the original. The engine copies it into F[U_LOOK + 1]. */
export const S_CRT = 5;
/** City seed, an integer 1 .. 4294967295; boot() builds the plan from it. Default 1984. */
export const S_SEED = 6;
/** Camera mode: 0 the tour, 1 free flight. The camera writes it. */
export const S_MODE = 7;
/** Reduced motion: 1 when the user asked for it. The engine copies 0.25 / 1 into F[U_LOOK + 2]. */
export const S_MOTION = 8;
export const S = new Float64Array(9);
S[S_TIER] = 2;
S[S_SEED] = 1984;

// ---- F: the CPU mirror of the uniform block (design 4.2; GLSL in src/common.glsl) -----------------
// Every member is a vec4 or mat4, so a slot is a float offset. The engine fills it each frame and
// uploads it once per pass; per-pass slots are marked (pass).
/** mat4 view-projection of the current pass (pass). Render space to clip space. */
export const U_VP = 0;
/** mat4 view-projection of the mirror camera, in both passes: where a render-space point lands in
 *  the mirror target. The mirror target is aligned with the main view, so a ground fragment can
 *  also just sample it at gl_FragCoord.xy / uRes.xy. */
export const U_MVP = 16;
/** x, z camera in tile coordinates [0, TILE); y camera height (negative in the mirror pass); w pass
 *  (0 main, 1 mirror). (pass) */
export const U_CAM = 32;
/** x seconds in [0, LOOP); y loop phase seconds / LOOP; z beats modulo 64; w pulse (1 - fract(beat))^3. */
export const U_TIME = 36;
/** x bar phase fract(beat / 4); y floor(beat) mod 16 (beats over four bars); z energy 0..1; w station. */
export const U_BEAT = 40;
/** x, y size of the target being drawn in pixels (pass); z tier 0..2; w density of the tier. */
export const U_RES = 44;
/** x R0, y R1 (the far fade of the tier, metres); z metres per pixel at 1 m from the camera in the
 *  main view (2 tan(fov/2) / main height; the minimum-pixel-size helpers use it); w unused. */
export const U_FADE = 48;
/** xyz camera right, w tan of the horizontal half field of view (pass). */
export const U_RIGHT = 52;
/** xyz camera up, w tan of the vertical half field of view (pass). */
export const U_UP = 56;
/** xyz camera forward, w unused (pass). */
export const U_FWD = 60;
/** x wetness (1), y CRT amount, z motion (1, or 0.25 with reduced motion), w unused. */
export const U_LOOK = 64;
// The mood block: MOOD_N floats from MOOD_BASE, eased together towards the mood's row of MOODS.
/** x uniform fog density per metre, y extra density at the ground, z height falloff per metre, w cap. */
export const U_FOG = 68;
/** xyz unit vector towards the sun, w unused. */
export const U_SUN = 72;
/** x star amount, y exposure, z glow (multiplier on neon), w unused. */
export const U_LEVEL = 76;
/** Sky gradient stops (rgb), sun disc colours (HDR rgb), fog colours towards and away from the sun,
 *  ambient lift for unlit surfaces. */
export const U_SKYTOP = 80;
export const U_SKYMID = 84;
export const U_SKYHOR = 88;
export const U_SUNTOP = 92;
export const U_SUNBOT = 96;
export const U_FOGWARM = 100;
export const U_FOGCOOL = 104;
export const U_AMBIENT = 108;
/** Eight vec4: the palette (rgb) times the mood's tint. Index i at U_PAL + 4 i. */
export const U_PAL = 112;
export const MOOD_BASE = 68;
export const MOOD_N = 76;
export const F_SIZE = 144;
export const F = new Float32Array(F_SIZE);

// ---- palette and moods ---------------------------------------------------------------------------
// Palette index: 0 magenta, 1 cyan, 2 ultraviolet, 3 orange, 4 yellow, 5 green, 6 red, 7 ice white.
export const PAL_MAGENTA = 0;
export const PAL_CYAN = 1;
export const PAL_VIOLET = 2;
export const PAL_ORANGE = 3;
export const PAL_YELLOW = 4;
export const PAL_GREEN = 5;
export const PAL_RED = 6;
export const PAL_WHITE = 7;
export const MOOD_SUNSET = 0;
export const MOOD_MIDNIGHT = 1;
export const MOOD_MIAMI = 2;

/** sRGB hex digits (6 characters) to a linear value times gain, into out[o..o+2]. */
function lin(hex: string, gain: number, out: Float32Array, o: number): void {
  for (let i = 0; i < 3; i++) {
    const c = parseInt(hex.slice(2 * i, 2 * i + 2), 16) / 255;
    out[o + i] = (c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92) * gain;
  }
}

/** The palette, linear rgb, 3 floats per entry (the original's `PALETTE`). */
export const PALETTE = new Float32Array(24);
/** MOODS: three rows of MOOD_N floats laid out exactly like F[MOOD_BASE ..], palette times tint
 *  included; the engine eases F towards a row. Values are the original's `moods.ts`. */
export const MOODS = new Float32Array(3 * MOOD_N);
{
  const pal = 'ff2bd6 19f0ff 9b4dff ff7a1a ffe14d 49ff7a ff2740 dff4ff'.split(' ');
  for (let i = 0; i < 8; i++) lin(pal[i]!, 1, PALETTE, 3 * i);
  // Per mood: fog x y z w, sun direction (unnormalised), stars exposure glow, the eight colours as
  // hex and gain in the order skyTop skyMid skyHorizon sunTop sunBottom fogWarm fogCool ambient,
  // then the tint.
  const rows = [
    '.00011 .00055 260 .96 0 .075 -1 .8 1 1 06021c 1 3a0d6e .9 ff3f8e 1.1 ffe85a 6 ff2f8a 4 a8247c .3 2c1670 .45 20104a .5 1 1 1',
    '.00009 .00045 300 .95 .35 .16 -1 1.6 1.1 1.1 010210 1 07103a .9 2a2a9c .9 e8f4ff 3 56c8ff 2.4 2c3aa8 .4 100e40 .5 0a0c38 .5 .9 1 1.15',
    '.00013 .0006 240 .96 -.25 .11 -1 .35 .92 .95 1b0a52 1 b03aa8 .9 ffb07a 1.2 fff3a0 6 ff5a5a 4.5 d0607a .5 46309a .5 3a1a66 .6 1.05 1 .95',
  ];
  for (let m = 0; m < 3; m++) {
    const v = rows[m]!.split(' ');
    const o = m * MOOD_N;
    const n = (i: number): number => Number(v[i]);
    MOODS[o] = n(0);
    MOODS[o + 1] = n(1);
    MOODS[o + 2] = 1 / n(2);
    MOODS[o + 3] = n(3);
    const l = Math.hypot(n(4), n(5), n(6));
    for (let i = 0; i < 3; i++) MOODS[o + 4 + i] = n(4 + i) / l;
    for (let i = 0; i < 3; i++) MOODS[o + 8 + i] = n(7 + i);
    for (let i = 0; i < 8; i++) lin(v[10 + 2 * i]!, n(11 + 2 * i), MOODS, o + 12 + 4 * i);
    for (let i = 0; i < 24; i++) MOODS[o + 44 + (i / 3 | 0) * 4 + i % 3] = PALETTE[i]! * n(26 + i % 3);
  }
}

// ---- tiers (design 5.2; the original's QUALITY) --------------------------------------------------
export const TIER_LOW = 0;
export const TIER_MEDIUM = 1;
export const TIER_HIGH = 2;
/** Columns of TIERS, one row of TIER_N per tier. */
export const T_RATIO = 0; // device pixel ratio cap
export const T_SCALE_MIN = 1; // render scale range
export const T_SCALE_MAX = 2;
export const T_MSAA = 3; // samples on the scene target, 0 off
export const T_MIRROR = 4; // mirror target size relative to the scene, 0 off
export const T_DENSITY = 5; // instance density
export const T_R0 = 6; // far fade start and end, metres
export const T_R1 = 7;
export const TIER_N = 8;
export const TIERS = new Float32Array([
  1, 0.5, 0.85, 0, 0, 0.35, 1300, 1800,
  1.5, 0.6, 1, 0, 0.5, 0.6, 1900, 2400,
  2, 0.7, 1, 4, 0.5, 1, 2500, 3100,
]);
/** Target formats by tier (row) for the scene, mirror and bloom targets (columns), as GL internal
 *  formats: 34842 RGBA16F (the default), 35898 R11F_G11F_B10F, 32856 RGBA8. Writable: post's init
 *  may set it; the engine reads it whenever it allocates targets. */
export const FMT_SCENE = 0;
export const FMT_MIRROR = 1;
export const FMT_BLOOM = 2;
export const FORMATS = new Uint16Array([34842, 34842, 34842, 34842, 34842, 34842, 34842, 34842, 34842]);

// ---- draw order bands (addLayer's order) ---------------------------------------------------------
// Opaque first, near to far where a layer can; the ground after the buildings so early depth
// rejection hides most of it; the sky at the far plane after every opaque; then additive light.
export const O_BUILD = 10;
export const O_STREET = 20;
export const O_AIR = 30;
export const O_GROUND = 40;
export const O_SKY = 50;
export const O_BEAMS = 60;
export const O_HOLO = 70;
export const O_SPRITES = 80;

// ---- texture units (sampler T<n> reads unit n) ---------------------------------------------------
/** 0 pass input (post), 1 mirror image, 2 cells (both bound by the engine every pass), 3 billboard
 *  atlas (its owner binds it), 4 instance records (drawSet binds them), 5 post's, 6 free, 7 the
 *  helper's scratch unit (textures are created and mipmapped there; no shader samples it). */
export const TEX_INPUT = 0;
export const TEX_MIRROR = 1;
export const TEX_CELLS = 2;
export const TEX_ATLAS = 3;
export const TEX_RECORDS = 4;

// ---- the instance store (design 3.5) -------------------------------------------------------------
/** Records per row of a set's record texture: a set of n records of k texels is a texture of
 *  REC_ROW * k by ceil(n / REC_ROW) RGBA32F texels. common.glsl's rec() relies on it. */
export const REC_ROW = 64;
/** Most records one set may hold: list entries are 16-bit. */
export const SET_MAX = 65535;

// ---- the city plan's records (T02 fills them; layouts are the original's) ------------------------
/** Cell bytes: 4 per cell, row-major (index cz * CELLS + cx). Height unit 4 m. */
export const CB_DISTRICT = 0;
export const CB_PALETTE = 1;
export const CB_HEIGHT = 2;
export const CB_SEED = 3;
export const CB_N = 4;
export const CELL_HEIGHT_UNIT = 4;
/** Districts. */
export const D_LOWRISE = 0;
export const D_MIDTOWN = 1;
export const D_DOWNTOWN = 2;
export const D_PLAZA = 3;
export const D_MEGA = 4;
/** Box record, 12 floats: centre x, base y, centre z, size x, y, z, style, colour A, colour B,
 *  seed, flags, building id. */
export const B_X = 0;
export const B_Y = 1;
export const B_Z = 2;
export const B_SX = 3;
export const B_SY = 4;
export const B_SZ = 5;
export const B_STYLE = 6;
export const B_COLA = 7;
export const B_COLB = 8;
export const B_SEED = 9;
export const B_FLAGS = 10;
export const B_BUILDING = 11;
export const B_N = 12;
/** Box styles. */
export const ST_PODIUM = 0;
export const ST_SHAFT = 1;
export const ST_GLASS = 2;
export const ST_SLAB = 3;
export const ST_STRIP = 4;
export const ST_CROWN = 5;
export const ST_SPIRE = 6;
export const ST_MEGA = 7;
export const ST_KIOSK = 8;
/** Box flags (bits). */
export const BF_ROOF = 1;
export const BF_STREET = 2;
export const BF_ROUND = 4;
export const BF_LANDMARK = 8;
/** Site record, 12 floats in creation order: kind, x, y, z, w, h, d, yaw, colour, seed, 0, 0. */
export const SI_KIND = 0;
export const SI_X = 1;
export const SI_Y = 2;
export const SI_Z = 3;
export const SI_W = 4;
export const SI_H = 5;
export const SI_D = 6;
export const SI_YAW = 7;
export const SI_COLOR = 8;
export const SI_SEED = 9;
export const SI_N = 12;
/** Site kinds, the original's order. */
export const K_HOLO_PANEL = 0;
export const K_HOLO_OBJECT = 1;
export const K_SEARCHLIGHT = 2;
export const K_PILLAR = 3;
export const K_LASER = 4;
export const K_ROOF_LIGHT = 5;
export const K_TICKER = 6;
/** Lane record, 8 floats: kind, axis, fixed coordinate, y, direction, grid line, slot, 0. */
export const LA_KIND = 0;
export const LA_AXIS = 1;
export const LA_FIXED = 2;
export const LA_Y = 3;
export const LA_DIR = 4;
export const LA_LINE = 5;
export const LA_SLOT = 6;
export const LA_N = 8;
/** Lane kinds. */
export const LK_STREET = 0;
export const LK_AVENUE = 1;
export const LK_SKY = 2;
/** Landmark record, 8 floats: kind, x, z, height, cell x, cell z, 0, 0. Megatowers tallest first,
 *  then plazas, then the one downtown. */
export const LM_KIND = 0;
export const LM_X = 1;
export const LM_Z = 2;
export const LM_HEIGHT = 3;
export const LM_CX = 4;
export const LM_CZ = 5;
export const LM_N = 8;
export const LMK_MEGA = 0;
export const LMK_PLAZA = 1;
export const LMK_DOWNTOWN = 2;

// ---- camera modes and the actions the camera reports to the app ---------------------------------
export const MODE_TOUR = 0;
export const MODE_FLY = 1;
/** Action codes the camera passes to the app's onAction(action) callback (cameraInit). The app
 *  turns them into toasts and HUD changes. */
export const ACT_MENU = 1; // the menu (Escape, or pointer lock lost unasked)
export const ACT_MUTE = 2; // sound on or off (M)
export const ACT_STATS = 3; // the stats overlay (H)
export const ACT_MOOD = 4; // next mood (T)
export const ACT_PHOTO = 5; // photo mode (P)
export const ACT_STATION = 6; // next station (R)
export const ACT_TOUR = 7; // now on the tour
export const ACT_FREE = 8; // now in free flight
export const ACT_VIEW = 10; // viewpoint n (0..5) was chosen: the action is ACT_VIEW + n

// ---- the radio's station table (read by audio, holograms and the app) ----------------------------
/** Stations in dial order, one per '|': frequency, name and genre separated by ','. The first
 *  STATIONS entries are on air (3 when FEAT_STATIONS5 is off; audio and the app decide that). */
export const STATION_TABLE =
  '88.8,SUNSET FM,OUTRUN|93.3,OBSIDIAN,DARKSYNTH|97.1,VELVET,CHILLWAVE|101.5,STARPORT,SPACESYNTH|104.3,PLAZA,MALLSOFT';
export const STATIONS = 5;

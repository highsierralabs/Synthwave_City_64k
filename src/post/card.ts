// DEV only (plans/T03-post.md M1): with `card=1` in the harness URL, a layer that draws the post
// test card (carddata.ts) into the scene target in place of any scene. Owner: T03.
import { addLayer } from '../engine';
import { bindTex, floatTex, FULL, gl, prog, state, tri } from '../gl';
import { O_SPRITES } from '../contracts';
import { CARD_H, CARD_W, cardData } from './carddata';
import src from './card.glsl';

/** Registers the card layer when `on`; drawn last, over whatever else is there. */
export function card(on: boolean): void {
  if (DEV && on) {
    const p = prog(src);
    const t = floatTex(CARD_W, CARD_H, cardData());
    addLayer(O_SPRITES + 1, () => {
      gl.useProgram(p);
      bindTex(0, t);
      state(FULL);
      tri();
    });
  }
}

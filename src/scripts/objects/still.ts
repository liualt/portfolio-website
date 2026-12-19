// Each 3D object has a still picture of itself at rest (src/assets/objects/stills/). The page
// shows it from the first paint, and it stays if WebGL never starts. present.ts swaps it for the
// live canvas once that has drawn.
//
// The pictures are made from the live objects, so they match them. In development each object
// hands a hook to registerStill, and scratch/stills/make-stills.mjs calls the hooks from headless
// Chrome and saves what they return. Only call this behind import.meta.env.DEV, so none of it
// reaches the built site.

import { rootRem } from '../shared/tokens';

export interface StillShot {
  /** The canvas as a PNG data URL, drawn at the requested density. */
  png: string;
  /** The canvas box in rem, measured from the object's place on the sheet. */
  box: { x: number; y: number; w: number; h: number };
}

interface Hook {
  canvas: HTMLCanvasElement;
  sheet: HTMLElement;
  scale: () => number;
  place: { x: number; y: number };
  /** Draw the object at rest into the canvas at this many pixels per sheet px. */
  shoot: (ratio: number) => void;
  /** Put the canvas back as it was. */
  restore: () => void;
}

declare global {
  interface Window {
    deskStills?: Record<string, (ratio: number) => StillShot>;
  }
}

export function registerStill(name: string, { canvas, sheet, scale, place, shoot, restore }: Hook) {
  window.deskStills ??= {};
  window.deskStills[name] = (ratio) => {
    shoot(ratio);
    // Read in the same task as the draw. The buffer isn't kept, so it's blank once composited.
    const png = canvas.toDataURL('image/png');
    const c = canvas.getBoundingClientRect();
    const s = sheet.getBoundingClientRect();
    restore();
    const rem = rootRem();
    const k = scale() * rem;
    const round = (v: number) => Math.round(v * 1e4) / 1e4;
    return {
      png,
      box: {
        x: round((c.left - s.left) / k - place.x),
        y: round((c.top - s.top) / k - place.y),
        w: round(c.width / k),
        h: round(c.height / k),
      },
    };
  };
}

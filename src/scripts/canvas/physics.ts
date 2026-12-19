// The few bits of desk physics the objects on the sheet share: the coffee mug as something solid,
// and the checks that keep things out of it. The mug never moves, so it's a handful of circles
// worked out once. Everything here is in sheet rem with y down the page, the way the prints
// measure. The 3D objects work in their own units (CSS px at the font size the page opened with,
// y up), so they convert the circles once when they mount.

import { COFFEE_MUG_PLACE } from '../../config/canvas-layout';
import { MUG_FOOTPRINT, MUG_HANDLE, MUG_HANDLE_BEARING, MUG_IMPACT } from '../../config/coffee-mug';
import { readLength, readNumber, rootRem } from '../shared/tokens';

// The mug's place depends on the screen (HOME_LAYOUT). The page says where before anything collides with it.
let mugPlace = COFFEE_MUG_PLACE;
export function setMugPlace(place: { x: number; y: number }) {
  mugPlace = place;
}

export interface Circle {
  x: number;
  y: number;
  r: number;
}

/** A turned rectangle with rounded corners: its middle, half sizes and corner radius, angle in radians. */
export interface Box {
  x: number;
  y: number;
  hw: number;
  hh: number;
  radius: number;
  angle: number;
}

/** Which way to move something out of a circle (a unit vector), and how far. */
export interface Push {
  nx: number;
  ny: number;
  depth: number;
}

/**
 * The mug as circles, seen from above: the body first, then two along the handle. The mug is
 * drawn by its own camera, so its rim looks a little bigger than its real size, the same way a
 * print grows as it's lifted. Each circle is grown by that rule for its height, so a disc that
 * stops against the mug stops at the rim you can see.
 */
export function mugFootprint(): Circle[] {
  const rem = rootRem();
  const D = readLength('--mug-diameter') / rem || 9.5;
  const H = readLength('--mug-height') / rem || 7.2;
  const liftScale = readNumber('--card-lift-scale') || 1;
  const liftHeight = readLength('--lift-height') / rem || 3.5;
  const grow = (h: number) => 1 + ((liftScale - 1) * h) / liftHeight;

  const { x, y } = mugPlace;
  const body = { x, y, r: (D / 2) * grow(H) };
  // The bearing turns down the page when negative, and the sheet's y points down.
  const a = (-MUG_HANDLE_BEARING * Math.PI) / 180;
  const g = grow(H * MUG_HANDLE.top);
  const r = D * MUG_FOOTPRINT.handleRadius;
  const along = (d: number) => ({ x: x + Math.cos(a) * d * g, y: y + Math.sin(a) * d * g, r: r * g });
  return [body, along(D * MUG_FOOTPRINT.handleFrom + r), along(D * MUG_FOOTPRINT.handleTo - r)];
}

let mugCanvas: HTMLCanvasElement | null | undefined;
let mugStill: HTMLImageElement | null | undefined;

/**
 * Whether the mug is visible on the sheet to bump into. If WebGL or the script fails, the canvas
 * is hidden while the still picture stays up, so the mug remains solid as long as either shows.
 */
export function mugSolid() {
  if (mugCanvas === undefined) mugCanvas = document.querySelector<HTMLCanvasElement>('[data-coffee-mug]');
  if (mugStill === undefined) mugStill = document.querySelector<HTMLImageElement>('[data-still="coffee-mug"]');
  return (!!mugCanvas && !mugCanvas.hidden) || (!!mugStill && !mugStill.hidden);
}

/** Push a circle of radius `r` at (x, y) out of circle `c`. */
export function pushCircleOffCircle(x: number, y: number, r: number, c: Circle): Push | null {
  const dx = x - c.x;
  const dy = y - c.y;
  const dist = Math.hypot(dx, dy);
  const depth = r + c.r - dist;
  if (depth <= 0) return null;
  if (dist < 1e-6) return { nx: 0, ny: 1, depth };
  return { nx: dx / dist, ny: dy / dist, depth };
}

/** Push a turned, rounded box out of circle `c`. */
export function pushBoxOffCircle(b: Box, c: Circle): Push | null {
  const cos = Math.cos(b.angle);
  const sin = Math.sin(b.angle);
  // The circle's middle in the box's own frame.
  const ox = c.x - b.x;
  const oy = c.y - b.y;
  const lx = ox * cos + oy * sin;
  const ly = -ox * sin + oy * cos;
  // The nearest point of the box's straight core, which the corner radius rounds out.
  const ix = b.hw - b.radius;
  const iy = b.hh - b.radius;
  const qx = Math.max(-ix, Math.min(ix, lx));
  const qy = Math.max(-iy, Math.min(iy, ly));
  let dx = lx - qx;
  let dy = ly - qy;
  let dist = Math.hypot(dx, dy);
  let depth: number;
  if (dist < 1e-6) {
    // The circle's middle is inside the core: move the box off through its nearest side.
    const ex = ix - Math.abs(lx);
    const ey = iy - Math.abs(ly);
    if (ex < ey) [dx, dy, depth] = [Math.sign(lx) || 1, 0, ex + b.radius + c.r];
    else [dx, dy, depth] = [0, Math.sign(ly) || 1, ey + b.radius + c.r];
  } else {
    depth = b.radius + c.r - dist;
    if (depth <= 0) return null;
    dx /= dist;
    dy /= dist;
  }
  // (dx, dy) points from the box towards the circle. The box moves the other way.
  return { nx: -(dx * cos - dy * sin), ny: -(dx * sin + dy * cos), depth };
}

/** What the mug hears when something hits or lands on it: where, in sheet rem, and how hard, from 0 to 1. */
export interface Impact {
  x: number;
  y: number;
  strength: number;
}

/**
 * Tell the mug something hit it or landed on it at (x, y) in sheet rem, moving at `speed` rem a
 * second, so its coffee can slosh. A touch too slow to count, such as something resting against
 * the mug, sends nothing.
 */
export function impact(sheet: HTMLElement, x: number, y: number, speed: number) {
  const strength = Math.min(1, speed / MUG_IMPACT.speed);
  if (!(strength >= MUG_IMPACT.least)) return;
  sheet.dispatchEvent(new CustomEvent<Impact>('desk-impact', { detail: { x, y, strength } }));
}

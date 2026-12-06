// The arithmetic behind the pan (canvas.ts).
// Each piece follows a platform that's been tuned for years, so the sheet moves the way scroll
// views already do under a thumb:
//
// - Release speed: a least-squares fit of the pointer's recent positions, as Android's
//   VelocityTracker does ("lsq2"), rather than an average of the last few moves, which one late or
//   doubled event threw off.
// - Glide: speed falls by the same share every ms, as UIScrollView's decelerationRate does, so where
//   a flick lands can be worked out the moment it's let go (Apple's "projection", WWDC18 Designing
//   Fluid Interfaces).
// - Edges: iOS's rubber band, (1 - 1 / (x * c / d + 1)) * d, then a critically damped spring back,
//   which returns as fast as it can without overshooting.
//
// Everything is solved in closed form from when a motion started, so a slow or dropped frame
// doesn't change where the sheet ends up.

export interface Sample {
  t: number;
  x: number;
  y: number;
}

/**
 * Speed at the newest sample, in px per ms, from a least-squares fit of position against time:
 * a parabola with three or more samples, a line with two.
 */
export function releaseVelocity(samples: Sample[]) {
  if (samples.length < 2) return { x: 0, y: 0 };
  const t0 = samples[samples.length - 1].t;
  const ts = samples.map((s) => s.t - t0);
  return { x: slopeAtZero(ts, samples.map((s) => s.x)), y: slopeAtZero(ts, samples.map((s) => s.y)) };
}

/** The first-order coefficient of a least-squares polynomial (degree 2, or 1 when that's all the data allows). */
function slopeAtZero(ts: number[], xs: number[]) {
  const n = ts.length;
  let s1 = 0, s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const t = ts[i];
    const t2 = t * t;
    s1 += t;
    s2 += t2;
    s3 += t2 * t;
    s4 += t2 * t2;
    y0 += xs[i];
    y1 += xs[i] * t;
    y2 += xs[i] * t2;
  }
  const line = () => {
    const d = n * s2 - s1 * s1;
    return d ? (n * y1 - s1 * y0) / d : 0;
  };
  if (n < 3) return line();
  // Normal equations for a + b t + c t², solved for b by Cramer's rule.
  const det = n * (s2 * s4 - s3 * s3) - s1 * (s1 * s4 - s3 * s2) + s2 * (s1 * s3 - s2 * s2);
  if (Math.abs(det) < 1e-9) return line();
  const detB = n * (y1 * s4 - s3 * y2) - y0 * (s1 * s4 - s3 * s2) + s2 * (s1 * y2 - y1 * s2);
  return detB / det;
}

/** How far a glide carries from `v` px/ms before it stops, slowing by `decay` per ms. */
export const glideDistance = (v: number, decay: number) => -v / Math.log(decay);

/** Where a glide is `t` ms after it started at `p0` with speed `v0`, and its speed then. */
export function glideAt(p0: number, v0: number, t: number, decay: number) {
  const k = Math.pow(decay, t);
  return { p: p0 + (v0 * (k - 1)) / Math.log(decay), v: v0 * k };
}

/**
 * A critically damped spring towards `target`, `t` ms after it started `x0` px from it with speed
 * `v0`. `response` is roughly how long it takes to settle, in ms.
 */
export function springAt(target: number, x0: number, v0: number, t: number, response: number) {
  const w = (2 * Math.PI) / response;
  const b = v0 + w * x0;
  const e = Math.exp(-w * t);
  return { p: target + (x0 + b * t) * e, v: (b - w * (x0 + b * t)) * e };
}

/** iOS's rubber band: how far the sheet shows past its edge for `over` px of pull, on a screen `size` px long. */
export const rubber = (over: number, size: number, c: number) => (1 - 1 / ((over * c) / size + 1)) * size;

/** The pull that shows the sheet `shown` px past its edge, the inverse of `rubber`. */
export const unrubber = (shown: number, size: number, c: number) => {
  // The band never reaches a whole screen, but a spring's overshoot isn't banded, so cap it.
  const s = Math.min(shown, size * 0.95);
  return ((size / c) * s) / (size - s);
};

/** `p` with anything past `lo` or `hi` stretched by the rubber band. */
export function band(p: number, lo: number, hi: number, size: number, c: number) {
  if (p > hi) return hi + rubber(p - hi, size, c);
  if (p < lo) return lo - rubber(lo - p, size, c);
  return p;
}

/** The pull behind a position `band` gave, so a drag can pick up a sheet that's mid-bounce. */
export function unband(p: number, lo: number, hi: number, size: number, c: number) {
  if (p > hi) return hi + unrubber(p - hi, size, c);
  if (p < lo) return lo - unrubber(lo - p, size, c);
  return p;
}

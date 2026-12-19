// The lanyard's physics: a row of points along the strap's middle, both ends sewn into the card's
// crimp. Each step the points carry on with a little of their last move, then alternating passes
// hold every segment to its fixed length and open bends sharper than the tape can make. The card
// and the strap pull on each other, so id-card.ts runs a step in parts (coast, relax, finish) and
// moves the card in between. The ribbon mesh is in strap.ts.

import * as THREE from 'three';
import { within } from '../glide';
import { mugSolid, pushCircleOffCircle, type Circle } from '../../canvas/physics';
import {
  LANYARD_BEND_STRENGTH,
  LANYARD_FINISH_ITERATIONS,
  LANYARD_GRIP,
  LANYARD_ITERATIONS,
  LANYARD_LENGTH,
  LANYARD_MAX_TURN,
  LANYARD_POINTS,
  LANYARD_SPREAD,
  LANYARD_SPREAD_STRENGTH,
  LANYARD_SPRING_BACK,
} from '../../../config/id-card';

/** Where the card lies on the paper: its middle and its turn. */
export interface Pose {
  x: number;
  y: number;
  angle: number;
}

interface LanyardOptions {
  /** Where a point in the card's own axes lies on the paper, for the card now or at a given pose. */
  toWorld: (lx: number, ly: number, at?: Pose) => { x: number; y: number };
  cardH: number;
  ribbonW: number;
  /** The top of the crimp in the card's axes, where both ends are sewn in. */
  endTop: number;
  /** The sheet's size, read on every step, since a font size change resizes it. */
  sheet: { readonly sheetW: number; readonly sheetH: number };
  /** The mug's footprint on the paper. */
  mug: Circle[];
}

/**
 * The shape the strap is dropped in: out of the crimp, up and round to the left in a wide loop,
 * crossing itself once on the way back the way a put-down lanyard does. Given in card heights
 * from the crimp, with the card's up as up. It's scaled until it's exactly the strap's length.
 */
const DROP_SHAPE: [number, number][] = [
  [-0.02, 0.12],
  [-0.12, 0.42],
  [-0.42, 0.66],
  [-0.9, 0.7],
  [-1.35, 0.5],
  [-1.55, 0.12],
  [-1.4, -0.24],
  [-1.0, -0.36],
  [-0.62, -0.18],
  [-0.42, 0.18],
  [-0.18, 0.46],
  [0.1, 0.5],
  [0.2, 0.28],
  [0.02, 0.12],
];

export function createLanyard({ toWorld, cardH, ribbonW, endTop, sheet, mug }: LanyardOptions) {
  const n = LANYARD_POINTS;
  const px = new Float32Array(n);
  const py = new Float32Array(n);
  const ox = new Float32Array(n);
  const oy = new Float32Array(n);
  const endOffset = ribbonW * 0.06;
  const totalLength = cardH * LANYARD_LENGTH;
  const segment = totalLength / (n - 1);
  // Minimum distance across two segments for a turn no sharper than LANYARD_MAX_TURN. Pushing the
  // two outer points apart opens a tight bend without shrinking the segments in between.
  const minChord = 2 * segment * Math.cos(THREE.MathUtils.degToRad(LANYARD_MAX_TURN) / 2);
  const spreadMin = ribbonW * LANYARD_SPREAD;

  {
    const a = toWorld(-endOffset, endTop);
    const b = toWorld(endOffset, endTop);
    const pathAt = (k: number) => {
      const points = [new THREE.Vector3(a.x, a.y, 0)];
      for (const [sx, sy] of DROP_SHAPE) {
        const w = toWorld(sx * cardH * k, endTop + sy * cardH * k);
        points.push(new THREE.Vector3(w.x, w.y, 0));
      }
      points.push(new THREE.Vector3(b.x, b.y, 0));
      return new THREE.CatmullRomCurve3(points, false, 'centripetal');
    };
    // Grow or shrink the shape until its length matches the strap's.
    let lo = 0.2;
    let hi = 4;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (pathAt(mid).getLength() < totalLength) lo = mid;
      else hi = mid;
    }
    const path = pathAt((lo + hi) / 2);
    for (let i = 0; i < n; i++) {
      const p = path.getPointAt(i / (n - 1));
      px[i] = p.x;
      py[i] = p.y;
    }
  }
  ox.set(px);
  oy.set(py);

  /** Keep a point of strap on the sheet, so it's never cut off at its edge. */
  const keepOnSheet = (i: number) => {
    const m = ribbonW * 0.6;
    px[i] = within(px[i], m, sheet.sheetW - m);
    py[i] = within(py[i], -sheet.sheetH + m, -m);
  };

  /**
   * Keep a point of strap out of the mug. Its last position moves with it, so the push doesn't
   * turn into speed and set the strap trembling against the mug.
   */
  const keepOffMug = (i: number) => {
    for (const m of mug) {
      const p = pushCircleOffCircle(px[i], py[i], ribbonW / 2, m);
      if (!p) continue;
      px[i] += p.nx * p.depth;
      py[i] += p.ny * p.depth;
      ox[i] += p.nx * p.depth;
      oy[i] += p.ny * p.depth;
    }
  };

  // The first two points of each strand are fixed to the crimp, so both leave it straight up the
  // card, the way they're sewn in.
  const pins: [number, number, number][] = [
    [0, -endOffset, endTop],
    [1, -endOffset, endTop + segment],
    [n - 2, endOffset, endTop + segment],
    [n - 1, endOffset, endTop],
  ];
  const pinEnds = () => {
    for (const [i, lx, ly] of pins) {
      const w = toWorld(lx, ly);
      px[i] = ox[i] = w.x;
      py[i] = oy[i] = w.y;
    }
  };
  pinEnds();

  // What's drawn is the strap part way from where it was before the last step to where it is now
  // (see the card's blend in id-card.ts).
  const beforeX = Float32Array.from(px);
  const beforeY = Float32Array.from(py);
  const shownX = Float32Array.from(px);
  const shownY = Float32Array.from(py);

  // How freely each point of strap moves when it's pulled back into shape, set at the start of each
  // pass by setWeights: the held point and the sewn ends not at all, unless a held strap is dragging
  // the card by its ends, when they give half way.
  const weights = new Float32Array(n);
  const setWeights = (held: number, ends: number) => {
    weights.fill(1);
    weights[0] = weights[1] = weights[n - 2] = weights[n - 1] = ends;
    if (held >= 0) weights[held] = 0;
  };

  const pull = (a: number, b: number, length: number, shorter: boolean, longer: boolean, k = 1) => {
    const dx = px[b] - px[a];
    const dy = py[b] - py[a];
    const d = Math.hypot(dx, dy) || 0.0001;
    if ((d < length && !shorter) || (d > length && !longer)) return;
    const wa = weights[a];
    const wb = weights[b];
    if (wa + wb === 0) return;
    const f = ((d - length) / d / (wa + wb)) * k;
    px[a] += dx * f * wa;
    py[a] += dy * f * wa;
    px[b] -= dx * f * wb;
    py[b] -= dy * f * wb;
  };

  /** Move point i a little towards the line between its neighbours. */
  const springBack = (i: number) => {
    if (!weights[i]) return;
    px[i] += ((px[i - 1] + px[i + 1]) / 2 - px[i]) * LANYARD_SPRING_BACK;
    py[i] += ((py[i - 1] + py[i + 1]) / 2 - py[i]) * LANYARD_SPRING_BACK;
  };

  /** Draw point i in to at most a segment from point j. */
  const tether = (i: number, j: number) => {
    const dx = px[i] - px[j];
    const dy = py[i] - py[j];
    const d = Math.hypot(dx, dy);
    if (d <= segment) return;
    px[i] = px[j] + (dx / d) * segment;
    py[i] = py[j] + (dy / d) * segment;
  };

  /**
   * Run alternating forward and backward passes over the strap's constraints. Alternating keeps
   * both strands symmetric and converges far quicker than sweeping one way. When `endsYield` is
   * set (a held strap dragging the card), the sewn ends yield only to tension, never to
   * compression or bending, so pushing a slack strap towards the card bows the loop rather than
   * shoving the card away.
   */
  const solve = (iterations: number, held: number, pulled: boolean, endsYield: boolean) => {
    for (let it = 0; it < iterations; it++) {
      const forward = (it & 1) === 0;
      setWeights(held, 0);
      if (pulled && it === 0) for (let i = 2; i < n - 2; i++) springBack(i);
      if (spreadMin > 0 && it < 4) for (let i = 3; i < n / 2 - 1; i++) pull(i, n - 1 - i, spreadMin, true, false, LANYARD_SPREAD_STRENGTH);
      // Bending runs before the segment length pass so every pass ends with the tape at its true length.
      if (forward) {
        for (let i = 0; i < n - 2; i++) pull(i, i + 2, minChord, true, false, LANYARD_BEND_STRENGTH);
      } else {
        for (let i = n - 3; i >= 0; i--) pull(i, i + 2, minChord, true, false, LANYARD_BEND_STRENGTH);
      }
      if (endsYield) {
        if (forward) {
          for (let i = 0; i < n - 1; i++) pull(i, i + 1, segment, true, false);
        } else {
          for (let i = n - 2; i >= 0; i--) pull(i, i + 1, segment, true, false);
        }
        setWeights(held, 0.5);
        if (forward) {
          for (let i = 0; i < n - 1; i++) pull(i, i + 1, segment, false, true);
        } else {
          for (let i = n - 2; i >= 0; i--) pull(i, i + 1, segment, false, true);
        }
      } else if (forward) {
        for (let i = 0; i < n - 1; i++) pull(i, i + 1, segment, true, true);
      } else {
        for (let i = n - 2; i >= 0; i--) pull(i, i + 1, segment, true, true);
      }
      for (let i = 2; i < n - 2; i++) keepOnSheet(i);
      if (mugSolid()) for (let i = 2; i < n - 2; i++) keepOffMug(i);
    }
  };

  return {
    n,
    /** The tape's fixed physical length, in world units, used to keep its print anchored to it. */
    totalLength,
    /** Where the strap is drawn, set by blend. */
    shownX,
    shownY,
    /** Fix the sewn ends to the crimp where the card is now. */
    pinEnds,
    /** Bring every loose point back onto the sheet, after it shrank. */
    keepOnSheet: () => {
      for (let i = 2; i < n - 2; i++) keepOnSheet(i);
    },
    /** Remember the strap as it is, before a step moves it. */
    remember: () => {
      beforeX.set(px);
      beforeY.set(py);
    },
    /** Work out what to draw, `t` of the way from before the last step to now, with the card drawn at `at`. */
    blend: (t: number, at: Pose) => {
      for (let i = 2; i < n - 2; i++) {
        shownX[i] = beforeX[i] + (px[i] - beforeX[i]) * t;
        shownY[i] = beforeY[i] + (py[i] - beforeY[i]) * t;
      }
      // The sewn ends follow the card as it's drawn, so the strap never comes away from the crimp.
      for (const [i, lx, ly] of pins) {
        const w = toWorld(lx, ly, at);
        shownX[i] = w.x;
        shownY[i] = w.y;
      }
    },
    /**
     * The start of a step: each point carries on with `keep` of its last move. That little
     * momentum is what lets it whip behind a thrown card and then lie still. Unless it's `pulled`,
     * the paper's grip stops a point that's barely moving.
     */
    coast: (keep: number, pulled: boolean) => {
      for (let i = 2; i < n - 2; i++) {
        let vx = (px[i] - ox[i]) * keep;
        let vy = (py[i] - oy[i]) * keep;
        if (!pulled && Math.abs(vx) + Math.abs(vy) < LANYARD_GRIP) vx = vy = 0;
        ox[i] = px[i];
        oy[i] = py[i];
        px[i] += vx;
        py[i] += vy;
      }
    },
    /** Put point i, held in the hand, at (x, y). */
    hold: (i: number, x: number, y: number) => {
      px[i] = ox[i] = x;
      py[i] = oy[i] = y;
    },
    /**
     * Pull the strap back into shape round the `held` point (-1 for none). A held strap can drag
     * its ends, and the card with them. Returns how far it dragged the ends, for the card to
     * follow before finish.
     */
    relax: (held: number, pulled: boolean) => {
      pinEnds();
      const e0x = (px[0] + px[n - 1]) / 2;
      const e0y = (py[0] + py[n - 1]) / 2;
      solve(LANYARD_ITERATIONS, held, pulled, held > 0);
      return { x: (px[0] + px[n - 1]) / 2 - e0x, y: (py[0] + py[n - 1]) / 2 - e0y };
    },
    /**
     * The end of a step, once the card has moved: re-sew the ends to it and lock every segment to
     * its fixed length. Returns how far the strap moved this step.
     */
    finish: (held: number) => {
      pinEnds();
      solve(LANYARD_FINISH_ITERATIONS, held, false, false);
      // If a held point has been pulled past what the strap can reach (such as a card stopped at
      // the sheet's edge), draw it back in so the held point lags behind the hand rather than
      // stretching the tape.
      if (held > 0) {
        for (let i = 2; i < held; i++) tether(i, i - 1);
        for (let i = n - 3; i > held; i--) tether(i, i + 1);
        for (let pass = 0; pass < 2; pass++) {
          tether(held, held - 1);
          tether(held, held + 1);
        }
        setWeights(-1, 0);
        for (let i = 0; i < n - 1; i++) pull(i, i + 1, segment, true, true);
        for (let i = n - 2; i >= 0; i--) pull(i, i + 1, segment, true, true);
        for (let i = 2; i < n - 2; i++) keepOnSheet(i);
        if (mugSolid()) for (let i = 2; i < n - 2; i++) keepOffMug(i);
        ox[held] = px[held];
        oy[held] = py[held];
      }
      let moved = 0;
      for (let i = 2; i < n - 2; i++) moved = Math.max(moved, Math.abs(px[i] - ox[i]) + Math.abs(py[i] - oy[i]));
      return moved;
    },
    /** Stop the strap dead where it lies. */
    stop: () => {
      ox.set(px);
      oy.set(py);
    },
  };
}

export type Lanyard = ReturnType<typeof createLanyard>;

// The Figma badge's shape: the logo file read, its edge traced and rounded into the outline the
// metal is built from, and the slight dome on its face.

import * as THREE from 'three';
import { BADGE_DOME, BADGE_OUTLINE } from '../../../config/figma-badge';

export interface Logo {
  width: number;
  height: number;
  paths: { d: string; fill: string }[];
}

/** The logo file's size and its coloured shapes, read as written. */
export function readLogo(source: string): Logo {
  const svg = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
  const box = (svg.getAttribute('viewBox') || '0 0 200 300').split(/[\s,]+/).map(Number);
  // The official file gives each shape its colour through a class in a <style> block, not a fill.
  const classFill = new Map<string, string>();
  for (const [, name, fill] of (svg.querySelector('style')?.textContent ?? '').matchAll(/\.([\w-]+)\s*\{[^}]*fill:\s*([^;}]+)/g)) {
    classFill.set(name, fill.trim());
  }
  const fillOf = (p: Element) => p.getAttribute('fill') || classFill.get(p.getAttribute('class') ?? '') || 'black';
  const paths = [...svg.querySelectorAll('path')].map((p) => ({ d: p.getAttribute('d') || '', fill: fillOf(p) }));
  return { width: box[2], height: box[3], paths };
}

/**
 * Each of the logo's shapes as a three.js shape, in the file's units (y down), read from its path.
 * This does what three.js's SVGLoader does for these paths, without the 25 KB loader: moves,
 * lines and Bézier curves, absolute and relative. The Figma file uses nothing else. An arc would
 * need the loader's arc maths, so a path with one stops the badge loading rather than drawing a
 * wrong shape.
 */
export function logoShapes(logo: Logo) {
  return logo.paths.map(({ d }) => {
    const path = new THREE.ShapePath();
    const tokens = d.match(/[a-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [];
    let i = 0;
    const num = () => Number(tokens[i++]);
    const numberNext = () => i < tokens.length && !/^[a-z]$/i.test(tokens[i]);
    // Where the pen is, where this part of the path began, and the last curve's second control
    // point with its kind, which a smooth curve (S after C, T after Q) mirrors.
    let x = 0;
    let y = 0;
    let startX = 0;
    let startY = 0;
    let control: { x: number; y: number; kind: 'C' | 'Q' } | null = null;
    let closed = false;
    const mirror = (kind: 'C' | 'Q') => (control?.kind === kind ? { x: x * 2 - control.x, y: y * 2 - control.y } : { x, y });
    while (i < tokens.length) {
      const command = tokens[i++];
      const type = command.toUpperCase();
      const rel = command !== type;
      // Anything after a close but a move carries on from where the closed part began.
      if (closed && type !== 'M' && type !== 'Z') path.moveTo(startX, startY);
      closed = false;
      if (type === 'Z') {
        if (path.currentPath) path.currentPath.autoClose = true;
        x = startX;
        y = startY;
        control = null;
        closed = true;
        continue;
      }
      let first = true;
      do {
        const ox = rel ? x : 0;
        const oy = rel ? y : 0;
        if (type === 'M' || type === 'L') {
          x = ox + num();
          y = oy + num();
          if (type === 'M' && first) {
            path.moveTo(x, y);
            startX = x;
            startY = y;
          } else path.lineTo(x, y);
          control = null;
        } else if (type === 'H' || type === 'V') {
          if (type === 'H') x = ox + num();
          else y = oy + num();
          path.lineTo(x, y);
          control = null;
        } else if (type === 'C' || type === 'S') {
          const c1 = type === 'C' ? { x: ox + num(), y: oy + num() } : mirror('C');
          control = { x: ox + num(), y: oy + num(), kind: 'C' };
          x = ox + num();
          y = oy + num();
          path.bezierCurveTo(c1.x, c1.y, control.x, control.y, x, y);
        } else if (type === 'Q' || type === 'T') {
          const c = type === 'Q' ? { x: ox + num(), y: oy + num() } : mirror('Q');
          control = { ...c, kind: 'Q' };
          x = ox + num();
          y = oy + num();
          path.quadraticCurveTo(c.x, c.y, x, y);
        } else {
          throw new Error(`The badge's logo path uses "${command}", which logoShapes doesn't read.`);
        }
        first = false;
      } while (numberNext());
    }
    return path.toShapes()[0];
  });
}

export type Point = { x: number; y: number };

/**
 * The outer edge of a black-on-clear picture, as one closed line in its pixels. Marching squares,
 * with each crossing placed between pixels by their alpha, so the edge is smooth rather than
 * stepped. Every crossing is linked to the next with the inside kept on the same side, and the
 * longest loop is the outline.
 */
function traceEdge(ctx: CanvasRenderingContext2D): Point[] {
  const { width: w, height: h } = ctx.canvas;
  const data = ctx.getImageData(0, 0, w, h).data;
  const at = (x: number, y: number) => data[(y * w + x) * 4 + 3] / 255;
  const crossing = (key: number): Point => {
    const cell = key >> 1;
    const x = cell % w;
    const y = (cell - x) / w;
    if (key & 1) {
      const a = at(x, y);
      return { x, y: y + (0.5 - a) / (at(x, y + 1) - a) };
    }
    const a = at(x, y);
    return { x: x + (0.5 - a) / (at(x + 1, y) - a), y };
  };
  // For each corner pattern (top left 8, top right 4, bottom right 2, bottom left 1), the crossings
  // it links, from one cell edge to the next: 0 top, 1 right, 2 bottom, 3 left.
  const links: number[][] = [[], [2, 3], [1, 2], [1, 3], [0, 1], [2, 3, 0, 1], [0, 2], [0, 3], [3, 0], [2, 0], [3, 0, 1, 2], [1, 0], [3, 1], [2, 1], [3, 2], []];
  const next = new Map<number, number>();
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const pattern = (at(x, y) >= 0.5 ? 8 : 0) | (at(x + 1, y) >= 0.5 ? 4 : 0) | (at(x + 1, y + 1) >= 0.5 ? 2 : 0) | (at(x, y + 1) >= 0.5 ? 1 : 0);
      const l = links[pattern];
      if (!l.length) continue;
      const edge = [(y * w + x) * 2, ((y * w + x + 1) * 2) | 1, ((y + 1) * w + x) * 2, ((y * w + x) * 2) | 1];
      for (let i = 0; i < l.length; i += 2) next.set(edge[l[i]], edge[l[i + 1]]);
    }
  }
  const seen = new Set<number>();
  let best: Point[] = [];
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop: Point[] = [];
    let key: number | undefined = start;
    while (key !== undefined && !seen.has(key)) {
      seen.add(key);
      loop.push(crossing(key));
      key = next.get(key);
    }
    if (loop.length > best.length) best = loop;
  }
  return best;
}

/** Thin a line to fewer points, none further than `tolerance` from it (Ramer-Douglas-Peucker). */
function thin(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points;
  const a = points[0];
  const b = points[points.length - 1];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  let far = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const d = Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len;
    if (d > far) [far, index] = [d, i];
  }
  if (far <= tolerance) return [a, b];
  return [...thin(points.slice(0, index + 1), tolerance).slice(0, -1), ...thin(points.slice(index), tolerance)];
}

/** Thin a closed loop: split it at its first point and the point furthest from it, and thin each half. */
function thinLoop(points: Point[], tolerance: number) {
  let index = 0;
  let far = 0;
  points.forEach((p, i) => {
    const d = Math.hypot(p.x - points[0].x, p.y - points[0].y);
    if (d > far) [far, index] = [d, i];
  });
  const one = thin(points.slice(0, index + 1), tolerance);
  const two = thin([...points.slice(index), points[0]], tolerance);
  return [...one.slice(0, -1), ...two.slice(0, -1)];
}

export const drawLoop = (ctx: CanvasRenderingContext2D, loop: Point[]) => {
  ctx.moveTo(loop[0].x, loop[0].y);
  for (const p of loop) ctx.lineTo(p.x, p.y);
  ctx.closePath();
};

/**
 * The logo grown by `margin` sheet px, as a closed line round its middle in world units (y up).
 * The logo's shapes meet at sharp inside corners, which the rounded-over edge can't follow, so
 * those are filled in to a curve of radius `fillet`: the logo is grown by margin plus fillet, and
 * the edge of that is shaved back by the fillet.
 */
export function outline(logo: Logo, s: number, margin: number, fillet: number) {
  const r = BADGE_OUTLINE.raster;
  const grow = margin + fillet;
  const pad = Math.ceil(grow * r) + 2;
  const w = logo.width * s;
  const h = logo.height * s;
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  ctx.canvas.width = Math.ceil(w * r) + pad * 2;
  ctx.canvas.height = Math.ceil(h * r) + pad * 2;
  ctx.save();
  ctx.translate(pad, pad);
  ctx.scale(s * r, s * r);
  ctx.lineJoin = 'round';
  ctx.lineWidth = (grow * 2) / s;
  for (const p of logo.paths) {
    const path = new Path2D(p.d);
    ctx.fill(path);
    if (grow > 0) ctx.stroke(path);
  }
  ctx.restore();
  let edge = traceEdge(ctx);
  if (fillet > 0) {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.beginPath();
    drawLoop(ctx, edge);
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineJoin = 'round';
    ctx.lineWidth = fillet * r * 2;
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    edge = traceEdge(ctx);
  }
  // From picture pixels to world units round the logo's middle, y up.
  const loop = edge.map((p) => ({ x: (p.x - pad) / r - w / 2, y: h / 2 - (p.y - pad) / r }));
  return thinLoop(loop, BADGE_OUTLINE.tolerance);
}

/** Whether (x, y) is inside a closed line, by counting crossings. */
export function inside(loop: Point[], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i];
    const b = loop[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/**
 * Tips the normals of the upward faces outwards, more the further they are from the middle, so a
 * flat face shades as if it were very slightly domed. A flat polished face reflects one point of
 * the room all over; a dome sweeps the reflection across it. `radius` is where the tip reaches
 * BADGE_DOME. Faces turned sideways, like the rim's wall, are left as they are.
 */
export function dome(geometry: THREE.BufferGeometry, radius: number) {
  const pos = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(normal, i);
    if (n.z <= 0) continue;
    const k = (BADGE_DOME * n.z) / radius;
    n.x += pos.getX(i) * k;
    n.y += pos.getY(i) * k;
    n.normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  normal.needsUpdate = true;
}

// The badge itself, built once from the Figma logo file: a metal body whose walls follow the
// file's curves, and the coloured enamel poured into its pools. figma-badge.ts lays it on the
// paper and handles the drag and throw.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { dome, logoShapes, type Logo } from './shape';
import { readValue } from '../../shared/tokens';
import {
  BADGE_CURVE_STEPS,
  BADGE_ENAMEL,
  BADGE_ENAMEL_ANISOTROPY,
  BADGE_ENAMEL_RASTER,
  BADGE_METAL_ROUGHNESS,
  BADGE_POOL,
  BADGE_WALL,
  BADGE_WALL_SHADOW,
} from '../../../config/figma-badge';

const rad = THREE.MathUtils.degToRad;

interface BadgeSizes {
  /** World units per logo unit. */
  s: number;
  /** The badge's height and thickness, its metal border, and the line between colours, in sheet px. */
  H: number;
  T: number;
  margin: number;
  line: number;
}

/**
 * The badge as one group, centred on its middle with its face towards +z. `light` is the sun's
 * direction, which the walls' shading in the enamel is drawn for.
 */
export function buildBadge(renderer: THREE.WebGLRenderer, logo: Logo, { s, H, T, margin, line }: BadgeSizes, light: { x: number; y: number }) {
  // The body, from the logo file's own curves. Each shape is a pool: a flat metal floor sunk below
  // the top, with a wall standing round it. Where two shapes meet, each wall reaches half a line
  // into its neighbour, so between colours there's one wall a line wide. Round the outside the
  // wall reaches out by the border instead, and its outer side runs down to the back.
  const rise = T * BADGE_WALL.rise;
  const floor = T / 2 - rise;
  const toWorld = (p: THREE.Vector2) => new THREE.Vector2((p.x - logo.width / 2) * s, (logo.height / 2 - p.y) * s);
  const shapes = logoShapes(logo);
  const cellPaths = logo.paths.map((p) => new Path2D(p.d));
  const probe = document.createElement('canvas').getContext('2d')!;
  const inAnotherCell = (own: number, p: THREE.Vector2) =>
    cellPaths.some((path, i) => i !== own && probe.isPointInPath(path, p.x / s + logo.width / 2, logo.height / 2 - p.y / s));
  const floors: THREE.BufferGeometry[] = [];
  const positions: number[] = [];
  const normals: number[] = [];
  shapes.forEach((shape, own) => {
    const ring = shape.getPoints(BADGE_CURVE_STEPS).map(toWorld);
    if (ring.length > 1 && ring[0].distanceTo(ring[ring.length - 1]) < 1e-6) ring.pop();
    const points = ring.filter((p, i) => p.distanceTo(ring[(i + 1) % ring.length]) > 1e-4);

    const floorPart = new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: floor + T / 2, bevelEnabled: false, curveSegments: BADGE_CURVE_STEPS });
    floorPart.translate(0, 0, -T / 2);
    floorPart.deleteAttribute('uv');
    floors.push(floorPart);

    // Outward is to the right of the line's direction when it runs anticlockwise.
    const n = points.length;
    const turn = THREE.ShapeUtils.isClockWise(points) ? -1 : 1;
    const outward = points.map((p, i) => {
      const a = points[(i - 1 + n) % n];
      const b = points[(i + 1) % n];
      const n1 = new THREE.Vector2(p.y - a.y, a.x - p.x).normalize().multiplyScalar(turn);
      const n2 = new THREE.Vector2(b.y - p.y, p.x - b.x).normalize().multiplyScalar(turn);
      const mid = n1.clone().add(n2).normalize();
      // A corner's offset is longer than the wall is wide, so both its sides stay the same width.
      const stretch = Math.min(BADGE_WALL.miter, 1 / Math.max(1e-3, mid.dot(n1)));
      return { dir: mid, stretch };
    });
    const shared = points.map((p, i) => inAnotherCell(own, p.clone().addScaledVector(outward[i].dir, line)));
    // How far out the wall reaches at each point, eased along the line so it doesn't step where
    // the outside meets a neighbour.
    let reach = shared.map((inside) => (inside ? line / 2 : margin));
    for (let pass = 0; pass < 2; pass++) reach = reach.map((r, i) => (reach[(i - 1 + n) % n] + r * 2 + reach[(i + 1) % n]) / 4);

    // The wall's cross-section, from the pool's side to the outside, as offsets from the line and
    // heights, each with its normal: straight up from the floor, over a rounded top, and down.
    const arc = rad(BADGE_WALL.arc);
    const section = (r: number) => {
      const half = (r + line / 2) / 2;
      const centre = r - half;
      const radius = half / Math.sin(arc);
      const drop = radius * (1 - Math.cos(arc));
      const out: { d: number; z: number; nd: number; nz: number }[] = [];
      const shoulder = T / 2 - drop;
      out.push({ d: -line / 2, z: floor, nd: -1, nz: 0 }, { d: -line / 2, z: shoulder, nd: -1, nz: 0 });
      for (let k = 0; k <= BADGE_WALL.steps; k++) {
        const a = -arc + (2 * arc * k) / BADGE_WALL.steps;
        out.push({ d: centre + radius * Math.sin(a), z: T / 2 - radius * (1 - Math.cos(a)), nd: Math.sin(a), nz: Math.cos(a) });
      }
      out.push({ d: r, z: shoulder, nd: 1, nz: 0 }, { d: r, z: -T / 2, nd: 1, nz: 0 });
      return out;
    };
    const vertex = (i: number, v: { d: number; z: number; nd: number; nz: number }) => {
      const { dir, stretch } = outward[i];
      const p = points[i];
      positions.push(p.x + dir.x * v.d * stretch, p.y + dir.y * v.d * stretch, v.z);
      normals.push(dir.x * v.nd, dir.y * v.nd, v.nz);
    };
    const sections = reach.map(section);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = sections[i];
      const b = sections[j];
      for (let k = 0; k < a.length - 1; k++) {
        // Skip the zero-width step where a side meets the rounded top: the two share a point.
        if (a[k].d === a[k + 1].d && a[k].z === a[k + 1].z) continue;
        // Wound so the faces look out of the wall whichever way the line runs.
        const [p0, p1] = turn > 0 ? [j, i] : [i, j];
        const [s0, s1] = turn > 0 ? [b, a] : [a, b];
        vertex(p0, s0[k]);
        vertex(p1, s1[k]);
        vertex(p1, s1[k + 1]);
        vertex(p0, s0[k]);
        vertex(p1, s1[k + 1]);
        vertex(p0, s0[k + 1]);
      }
    }
  });
  const walls = new THREE.BufferGeometry();
  walls.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  walls.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  const bodyGeometry = mergeGeometries([...floors, walls]);
  floors.forEach((g) => g.dispose());
  walls.dispose();
  dome(bodyGeometry, H / 2);
  const metal = new THREE.MeshStandardMaterial({
    color: new THREE.Color(readValue('--badge-metal')),
    metalness: 1,
    roughness: BADGE_METAL_ROUGHNESS,
  });
  const body = new THREE.Mesh(bodyGeometry, metal);

  // The enamel: each shape in its own colour, a little richer than the file's flat colour, the way
  // glossy enamel looks. Each is drawn shrunk by half a line so the black metal shows between them.
  const enamelCanvas = document.createElement('canvas');
  const er = BADGE_ENAMEL_RASTER;
  enamelCanvas.width = Math.ceil(logo.width * s * er);
  enamelCanvas.height = Math.ceil(logo.height * s * er);
  const drawCells = (ctx: CanvasRenderingContext2D, fill: (colour: string) => string) => {
    ctx.save();
    ctx.scale(ctx.canvas.width / logo.width, ctx.canvas.height / logo.height);
    ctx.lineWidth = line / s;
    ctx.lineJoin = 'round';
    for (const p of logo.paths) {
      const path = new Path2D(p.d);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = fill(p.fill);
      ctx.fill(path);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.stroke(path);
    }
    ctx.restore();
  };
  const hsl = { h: 0, s: 0, l: 0 };
  const richer = (colour: string) => {
    const c = new THREE.Color().setStyle(colour, THREE.SRGBColorSpace);
    c.getHSL(hsl, THREE.SRGBColorSpace);
    c.setHSL(hsl.h, Math.min(1, hsl.s * BADGE_ENAMEL.saturate), hsl.l, THREE.SRGBColorSpace);
    return c.getStyle(THREE.SRGBColorSpace);
  };
  const enamelCtx = enamelCanvas.getContext('2d')!;
  drawCells(enamelCtx, richer);
  // Each wall shades the pool on its far side from the sun, as far as its height throws a shadow,
  // and the pool's edge against the wall facing the sun is tinted white.
  // The walls are everything that isn't a cell, padded past the picture so the outer rim casts too.
  // Their shadow is drawn from off the canvas so only the shadow lands, then laid over the enamel.
  {
    const w = enamelCanvas.width;
    const h = enamelCanvas.height;
    const pad = Math.ceil((rise + BADGE_WALL_SHADOW.blur * 2) * er);
    const walls = document.createElement('canvas');
    walls.width = w + pad * 2;
    walls.height = h + pad * 2;
    const wctx = walls.getContext('2d')!;
    wctx.fillRect(0, 0, walls.width, walls.height);
    wctx.globalCompositeOperation = 'destination-out';
    wctx.translate(pad, pad);
    wctx.scale(w / logo.width, h / logo.height);
    for (const path of cellPaths) wctx.fill(path);
    // Casts the walls onto the enamel in `colour`, shifted by (dx, dy) picture px and blurred.
    const cast = (colour: string, dx: number, dy: number, blur: number) => {
      const shade = document.createElement('canvas');
      shade.width = w;
      shade.height = h;
      const sctx = shade.getContext('2d')!;
      const away = walls.width * 2;
      sctx.shadowColor = colour;
      sctx.shadowBlur = blur * er;
      sctx.shadowOffsetX = away + dx;
      sctx.shadowOffsetY = dy;
      sctx.drawImage(walls, -away - pad, -pad);
      enamelCtx.save();
      enamelCtx.globalCompositeOperation = 'source-atop';
      enamelCtx.drawImage(shade, 0, 0);
      enamelCtx.restore();
    };
    // A wall `rise` tall throws its shadow rise times the sun's lean, away from the sun.
    cast(readValue('--badge-wall-shadow'), -light.x * rise * er, light.y * rise * er, BADGE_WALL_SHADOW.blur);
    // On the walls' other side the enamel climbs to meet them and faces the sun, so it carries a
    // white tint along that edge.
    const g = BADGE_WALL_SHADOW.glint;
    cast(readValue('--badge-wall-glint'), light.x * rise * g.reach * er, -light.y * rise * g.reach * er, g.blur);
  }
  const enamelMap = new THREE.CanvasTexture(enamelCanvas);
  enamelMap.colorSpace = THREE.SRGBColorSpace;
  enamelMap.anisotropy = Math.min(BADGE_ENAMEL_ANISOTROPY, renderer.capabilities.getMaxAnisotropy());

  // Poured enamel settles below the walls and climbs them a little at its edge, which is where its
  // gloss comes from: the reflection runs along the curved rim of each pool. The pools are a blurred
  // copy of the cells, read as heights and turned into a normal map.
  const poolNormals = (() => {
    const pr = BADGE_POOL.raster;
    const w = Math.ceil(logo.width * s * pr);
    const h = Math.ceil(logo.height * s * pr);
    const mask = document.createElement('canvas');
    mask.width = w;
    mask.height = h;
    drawCells(mask.getContext('2d')!, () => 'white');
    const blurred = document.createElement('canvas');
    blurred.width = w;
    blurred.height = h;
    const ctx = blurred.getContext('2d', { willReadFrequently: true })!;
    // Blurred by its shadow, drawn from off the canvas, since Safari ignores ctx.filter.
    const away = w * 2;
    ctx.shadowColor = 'white';
    ctx.shadowBlur = BADGE_POOL.radius * pr;
    ctx.shadowOffsetX = away;
    ctx.drawImage(mask, -away, 0);
    const height = ctx.getImageData(0, 0, w, h).data;
    const at = (x: number, y: number) => height[(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4 + 3] / 255;
    const out = ctx.createImageData(w, h);
    // Height in sheet px is the blurred value times the pool's depth. The slope is per sheet px.
    const k = (BADGE_POOL.depth * pr) / 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // The pool is lowest in the middle and climbs where the blur fades, at the walls, so its
        // height is one less the blurred value. The picture's y runs down and the face's up.
        const nx = (at(x + 1, y) - at(x - 1, y)) * k;
        const ny = -(at(x, y + 1) - at(x, y - 1)) * k;
        const len = Math.hypot(nx, ny, 1);
        const i = (y * w + x) * 4;
        out.data[i] = (nx / len) * 127.5 + 127.5;
        out.data[i + 1] = (ny / len) * 127.5 + 127.5;
        out.data[i + 2] = (1 / len) * 127.5 + 127.5;
        out.data[i + 3] = 255;
      }
    }
    ctx.shadowColor = 'transparent';
    ctx.putImageData(out, 0, 0);
    const map = new THREE.CanvasTexture(blurred);
    map.colorSpace = THREE.NoColorSpace;
    return map;
  })();

  const enamelGeometry = new THREE.PlaneGeometry(logo.width * s, logo.height * s, BADGE_ENAMEL.grid, BADGE_ENAMEL.grid);
  dome(enamelGeometry, H / 2);
  const enamel = new THREE.Mesh(
    enamelGeometry,
    new THREE.MeshStandardMaterial({
      map: enamelMap,
      normalMap: poolNormals,
      roughness: BADGE_ENAMEL.roughness,
      envMapIntensity: BADGE_ENAMEL.shine,
      transparent: true,
      depthWrite: false,
    }),
  );
  enamel.position.z = floor + BADGE_ENAMEL.above;
  enamel.renderOrder = 3;

  const badge = new THREE.Group();
  badge.add(body, enamel);
  return badge;
}

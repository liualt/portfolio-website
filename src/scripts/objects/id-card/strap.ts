// The ID card's strap as drawn: the satin tape, three columns wide so it can cup and tip onto its
// edge where it curves, and its shade on the paper. The card works out where the strap's points
// are. This lays the mesh along them.

import * as THREE from 'three';
import { readLength, readValue } from '../../shared/tokens';
import { shadowRule, splitAlpha, wrap } from '../desk';
import { LANYARD_EDGE_EASE, LANYARD_EDGE_RADIUS, LANYARD_EDGE_TILT, LANYARD_ROUGHNESS } from '../../../config/id-card';

const rad = THREE.MathUtils.degToRad;

export interface StrapSpec {
  /** How many points the strap's physics has. */
  n: number;
  /** The tape's fixed physical length, in world units, so the print stays anchored to it. */
  totalLength: number;
  ribbonW: number;
  /** The strap's print, or null for a plain strap in --lanyard-color. */
  strapImage: HTMLImageElement | null;
  texture: (img: HTMLImageElement) => THREE.Texture;
}

export function createStrap(scene: THREE.Scene, { n, totalLength, ribbonW, strapImage, texture }: StrapSpec) {
  // The strap's print. Satin tape is smooth and glossy, so the print and the soft boxes it
  // reflects are all it needs.
  let printMap: THREE.Texture | null = null;
  if (strapImage) {
    printMap = texture(strapImage);
    printMap.wrapS = THREE.RepeatWrapping;
  }
  const tileRatio = strapImage ? strapImage.naturalWidth / strapImage.naturalHeight : 4;
  const ribbonMaterial = new THREE.MeshStandardMaterial({
    color: printMap ? 0xffffff : new THREE.Color(readValue('--lanyard-color')),
    map: printMap,
    roughness: LANYARD_ROUGHNESS,
    side: THREE.DoubleSide,
  });

  // The strap mesh: three columns across, so the tape can cup very slightly, the way it never
  // lies perfectly flat.
  const columns = [0, 0.5, 1];
  const cup = [-0.22, 0, 0.22];
  const perSegment = 4;
  const samples = (n - 1) * perSegment + 1;
  const cols = columns.length;
  const ribbonGeometry = new THREE.BufferGeometry();
  const rPos = new Float32Array(samples * cols * 3);
  const rNormal = new Float32Array(samples * cols * 3);
  const rUv = new Float32Array(samples * cols * 2);
  // Anchored to the tape's own fixed length rather than its live arc length, so logos never
  // slide into or out of the crimp when a bend tightens. Because the length is fixed, the UVs
  // never change once built.
  for (let s = 0; s < samples; s++) {
    const u = ((s / (samples - 1)) * totalLength) / (ribbonW * tileRatio);
    for (let c = 0; c < cols; c++) {
      const q = (s * cols + c) * 2;
      rUv[q] = u;
      // The print's top edge runs along the strap's left side as it travels, so the lettering
      // reads forwards.
      rUv[q + 1] = columns[c];
    }
  }
  const index: number[] = [];
  for (let s = 0; s < samples - 1; s++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = s * cols + c;
      const b = a + cols;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  ribbonGeometry.setIndex(index);
  ribbonGeometry.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  ribbonGeometry.setAttribute('normal', new THREE.BufferAttribute(rNormal, 3));
  ribbonGeometry.setAttribute('uv', new THREE.BufferAttribute(rUv, 2));
  const ribbon = new THREE.Mesh(ribbonGeometry, ribbonMaterial);
  ribbon.frustumCulled = false;
  scene.add(ribbon);

  // The strap's own shade on the paper, the sheet's one shadow: a copy of the strap, widened by
  // the shadow's blur so its edges are soft, moved away from the sun. How high it casts from
  // changes along the strap. Lying flat it's --lanyard-height, and where it curves and tips onto
  // its edge it stands as tall as it is wide, so there it casts a long shadow like a little wall.
  const strapRule = shadowRule();
  const strapHeight = readLength('--lanyard-height');
  const strapShade = splitAlpha(strapRule(0).color);
  const shadeAlpha = document.createElement('canvas');
  shadeAlpha.width = 1;
  shadeAlpha.height = 64;
  {
    const ctx = shadeAlpha.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'black');
    g.addColorStop(0.4, 'white');
    g.addColorStop(0.6, 'white');
    g.addColorStop(1, 'black');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1, 64);
  }
  const shadeGeometry = new THREE.BufferGeometry();
  const sPos = new Float32Array(samples * 2 * 3);
  const sUv = new Float32Array(samples * 2 * 2);
  const shadeIndex: number[] = [];
  for (let s = 0; s < samples - 1; s++) {
    const a = s * 2;
    shadeIndex.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    sUv.set([0, 1, 0, 0], s * 4);
  }
  sUv.set([0, 1, 0, 0], (samples - 1) * 4);
  shadeGeometry.setIndex(shadeIndex);
  shadeGeometry.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  shadeGeometry.setAttribute('uv', new THREE.BufferAttribute(sUv, 2));
  const shade = new THREE.Mesh(
    shadeGeometry,
    new THREE.MeshBasicMaterial({
      color: strapShade.color,
      alphaMap: new THREE.CanvasTexture(shadeAlpha),
      transparent: true,
      opacity: strapShade.alpha,
      depthWrite: false,
      // Its triangles wind clockwise as seen from above, so a front-only material culled the
      // whole shade and the strap cast nothing.
      side: THREE.DoubleSide,
    }),
  );
  shade.frustumCulled = false;
  scene.add(shade);

  const curvePoints = Array.from({ length: n }, () => new THREE.Vector3());
  const curve = new THREE.CatmullRomCurve3(curvePoints, false, 'centripetal');
  const sampleX = new Float32Array(samples);
  const sampleY = new Float32Array(samples);
  const p = new THREE.Vector3();
  const tangent = new THREE.Vector3();

  function update(xs: Float32Array, ys: Float32Array, endZ: number) {
    const rise = 2;
    for (let i = 0; i < n; i++) {
      const fromEnd = Math.min(i, n - 1 - i);
      const k = fromEnd < rise ? 1 - fromEnd / rise : 0;
      // Each point a hair higher than the last, so where the strap crosses itself one strand lies
      // cleanly over the other.
      const z = 0.4 + (i / n) * 1.2 + (endZ - 0.4) * k * k;
      curvePoints[i].set(xs[i], ys[i], z);
    }
    // How the tape tips onto its edge along its length, from how sharply it curves there.
    const edgeCurve = 1 / (ribbonW * LANYARD_EDGE_RADIUS);
    const edgeMost = rad(LANYARD_EDGE_TILT);
    let roll = 0;
    let lastAngle = NaN;
    for (let s = 0; s < samples; s++) {
      const t = s / (samples - 1);
      curve.getPoint(t, p);
      curve.getTangent(t, tangent);
      const len = Math.hypot(tangent.x, tangent.y) || 1;
      const tx = tangent.x / len;
      const ty = tangent.y / len;
      // Curvature: how far the heading turned since the last sample, per px along.
      const heading = Math.atan2(ty, tx);
      const ds = s > 0 ? Math.hypot(p.x - sampleX[s - 1], p.y - sampleY[s - 1]) : 0;
      const bend = s > 0 && ds > 0 ? wrap(heading - lastAngle) / ds : 0;
      lastAngle = heading;
      // Tipped towards the inside of the curve, eased along the strap so it turns over gradually.
      const want = Math.sign(bend) * Math.min(1, Math.abs(bend) / edgeCurve) * edgeMost;
      roll += (want - roll) * LANYARD_EDGE_EASE;
      const cr = Math.cos(roll);
      const sr = Math.sin(roll);
      sampleX[s] = p.x;
      sampleY[s] = p.y;
      // Across the strap, flat on the paper, then tipped up by the roll.
      const ax = -ty;
      const ay = tx;
      for (let c = 0; c < cols; c++) {
        const off = (columns[c] - 0.5) * ribbonW;
        const o = (s * cols + c) * 3;
        rPos[o] = p.x + ax * off * cr;
        rPos[o + 1] = p.y + ay * off * cr;
        // The low edge stays down and the high edge lifts, kept to a hair: seen from above the
        // narrowing and the light show the tilt, and a full-height edge would poke up through the card.
        rPos[o + 2] = p.z + (off * sr + (ribbonW / 2) * Math.abs(sr)) / ribbonW;
        // The roll and the slight cupping both tip the normal sideways.
        const tip = roll + cup[c];
        rNormal[o] = -ax * Math.sin(tip);
        rNormal[o + 1] = -ay * Math.sin(tip);
        rNormal[o + 2] = Math.cos(tip);
      }
      // The shade. Down on screen is down in y here, so the CSS-style offset flips. Flat, the
      // whole strap's shade moves by the offset. On its edge it's a wall from the paper up, so
      // its shade runs from its foot out to where its top edge's shadow lands, and widens by
      // however much of that runs across the strap.
      const cast = strapRule(strapHeight + ribbonW * Math.abs(sr) + p.z);
      const shift = { x: cast.x, y: -cast.y };
      const reachAcross = Math.abs(shift.x * ax + shift.y * ay);
      const carry = 0.5 + 0.5 * cr;
      const sw = (ribbonW / 2) * cr + (reachAcross * (1 - cr)) / 2 + cast.blur / 2;
      const scx = p.x + shift.x * carry;
      const scy = p.y + shift.y * carry;
      const so = s * 6;
      sPos[so] = scx + ax * sw;
      sPos[so + 1] = scy + ay * sw;
      sPos[so + 2] = 0.05;
      sPos[so + 3] = scx - ax * sw;
      sPos[so + 4] = scy - ay * sw;
      sPos[so + 5] = 0.05;
    }
    ribbonGeometry.attributes.position.needsUpdate = true;
    ribbonGeometry.attributes.normal.needsUpdate = true;
    shadeGeometry.attributes.position.needsUpdate = true;
  }

  return {
    /** Points along the strap as last drawn, for finding the strap under a pointer. */
    samples,
    perSegment,
    sampleX,
    sampleY,
    /**
     * Lay the strap along the points (xs, ys). Near the crimp it rises to `endZ`, which follows the
     * card up when it's lifted.
     */
    update,
  };
}

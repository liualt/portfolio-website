// The paper under the mug, drawn once into one texture: the mug's shadow and an old ring stain.
// The shadow is the sheet's one shadow, cast from every height of the mug, so the top of the wall
// casts furthest and softest.

import * as THREE from 'three';
import { blurredFill, sunShadow } from '../desk';
import { random } from './geometry';
import { readNumber, readValue } from '../../shared/tokens';
import { MUG_HANDLE_BEARING, MUG_SHADOW, MUG_STAIN } from '../../../config/coffee-mug';

const rad = THREE.MathUtils.degToRad;

interface PaperOptions {
  /** Half the side of the square the texture covers, centred on the mug, in sheet px. */
  half: number;
  /** The mug's diameter and height, its foot's radius and where its lip starts curving in. */
  D: number;
  H: number;
  footR: number;
  lipZ: number;
  /** The outside wall's radius at a height. */
  outerAt: (z: number) => number;
  /** The handle's centre line, before it's turned to its bearing, and its half width and depth. */
  handleCurve: THREE.Curve<THREE.Vector3>;
  handleHalfWidth: number;
  handleHalfDepth: number;
  /** The stain's middle, from the mug's, y up, and its radius. */
  stainAt: { x: number; y: number };
  stainR: number;
}

export function paperTexture({ half, D, H, footR, lipZ, outerAt, handleCurve, handleHalfWidth, handleHalfDepth, stainAt, stainR }: PaperOptions) {
  const scale = 2;
  const size = half * 2 * scale;
  const make = (k: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = half * 2 * k;
    const ctx = c.getContext('2d', { willReadFrequently: k !== scale })!;
    ctx.setTransform(k, 0, 0, k, half * k, half * k);
    return [c, ctx] as const;
  };
  const [out, ctx] = make(scale);

  // The stain: a thin ring darker at its edge, where the coffee dried, uneven all round.
  const rand = random(MUG_STAIN.seed);
  const stain = readValue('--mug-stain');
  const phase = [rand() * 6.3, rand() * 6.3, rand() * 6.3];
  const wander = (a: number) => 1 + MUG_STAIN.wobble * (Math.sin(3 * a + phase[0]) + 0.5 * Math.sin(7 * a + phase[1]) + 0.25 * Math.sin(13 * a + phase[2]));
  const sx = stainAt.x;
  const sy = -stainAt.y;
  ctx.fillStyle = stain;
  ctx.globalAlpha = readNumber('--mug-stain-fill-opacity');
  ctx.beginPath();
  for (let i = 0; i <= 180; i++) {
    const a = (i / 180) * Math.PI * 2;
    const r = stainR * wander(a);
    ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
  }
  ctx.fill();
  const edge = readNumber('--mug-stain-edge-opacity');
  ctx.strokeStyle = stain;
  ctx.lineCap = 'round';
  const steps = 240;
  const gapAt = rand() * Math.PI * 2;
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * Math.PI * 2;
    const a1 = ((i + 1) / steps) * Math.PI * 2;
    // One stretch of the ring is fainter, where the foot sat a little lighter.
    const toGap = Math.abs(Math.atan2(Math.sin(a0 - gapAt), Math.cos(a0 - gapAt)));
    const strength = 1 - (1 - MUG_STAIN.gap) * Math.exp(-((toGap / 0.7) ** 2));
    ctx.globalAlpha = edge * strength * (0.75 + 0.25 * Math.sin(a0 * 23 + phase[1]));
    ctx.lineWidth = 0.9 + 0.7 * (0.5 + 0.5 * Math.sin(a0 * 11 + phase[2]));
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a0) * stainR * wander(a0), sy + Math.sin(a0) * stainR * wander(a0));
    ctx.lineTo(sx + Math.cos(a1) * stainR * wander(a1), sy + Math.sin(a1) * stainR * wander(a1));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // The shadow. Each height of the mug is cast along the sun as a blurred shape in white on black,
  // kept with "lighten" so overlapping heights take the darkest shadow rather than adding up.
  // That coverage then becomes the shadow's alpha.
  // The shadow is soft all over, so it's drawn at half the resolution and scaled up.
  const castScale = scale / 2;
  const castSize = half * 2 * castScale;
  const [cast, cc] = make(castScale);
  cc.fillStyle = 'black';
  cc.fillRect(-half, -half, half * 2, half * 2);
  cc.globalCompositeOperation = 'lighten';
  const grey = (v: number) => `rgb(${v * 255} ${v * 255} ${v * 255})`;
  blurredFill(cc, grey(MUG_SHADOW.ambient), D * MUG_SHADOW.ambientBlur, castScale, () => cc.arc(0, 0, footR * 1.15, 0, Math.PI * 2));
  for (let i = 0; i <= MUG_SHADOW.steps; i++) {
    const z = (i / MUG_SHADOW.steps) * H;
    const r = outerAt(Math.min(z, lipZ));
    const c = sunShadow(z);
    blurredFill(cc, 'white', c.blur / 2, castScale, () => cc.arc(c.x, c.y, r, 0, Math.PI * 2));
  }
  const turn = rad(MUG_HANDLE_BEARING);
  const p = new THREE.Vector3();
  const handleR = (handleHalfWidth + handleHalfDepth) / 2;
  for (let i = 0; i <= MUG_SHADOW.handleSteps; i++) {
    handleCurve.getPoint(i / MUG_SHADOW.handleSteps, p);
    const c = sunShadow(p.z);
    const x = p.x * Math.cos(turn) + c.x;
    const y = -p.x * Math.sin(turn) + c.y;
    blurredFill(cc, 'white', c.blur / 2, castScale, () => cc.arc(x, y, handleR, 0, Math.PI * 2));
  }
  const pixels = cc.getImageData(0, 0, castSize, castSize);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i + 3] = d[i];
    d[i] = d[i + 1] = d[i + 2] = 0;
  }
  cc.setTransform(1, 0, 0, 1, 0, 0);
  cc.globalCompositeOperation = 'copy';
  cc.putImageData(pixels, 0, 0);
  cc.globalCompositeOperation = 'source-in';
  cc.fillStyle = readValue('--shadow-color');
  cc.fillRect(0, 0, castSize, castSize);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(cast, 0, 0, size, size);

  const texture = new THREE.CanvasTexture(out);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

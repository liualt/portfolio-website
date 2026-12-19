// The ID card's hand-built parts: the room the card and the clip reflect, and the clip itself, a
// steel split ring through the card's slot and the crimp the strap's two ends are sewn into.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { roundedRect, studioEnvironment, type Panel } from '../desk';
import { readValue } from '../../shared/tokens';
import { STUDIO_SIZE } from '../../../config/desk-objects';

const rad = THREE.MathUtils.degToRad;

/**
 * What the card and the clip reflect. A flat card looking straight up sees the dark ceiling, so its
 * print reads clean. Lean it and a window slides across. Metal shows only what it reflects, and a
 * small clip lying flat looks straight up, so the metal's room has a bright ceiling light right
 * above and a lighter grey room round it, which is how nickel reads in a photo of a desk: bright,
 * with dark edges where it turns away.
 */
export function cardStudio(pmrem: THREE.PMREMGenerator, forMetal = false) {
  const panels: Panel[] = [
    // A tall window up and to the left, where the paper's light comes from. It sits just past what
    // a flat card reflects, so a lean slides its soft edge onto the card.
    { angle: 22, bearing: -40, w: 30, h: 70, power: 2.4, spin: 40 },
    // A broad, faint glow nearer overhead: the soft sheen a laminated card shows on a desk.
    { angle: 8, bearing: -35, w: 18, h: 24, power: 0.1, spin: 40 },
    // A narrow strip on the right, so leaning the other way also catches something.
    { angle: 24, bearing: 120, w: 9, h: 44, power: 1, spin: -30 },
    // A dim floor bounce, for the edges and the metal.
    { angle: 80, bearing: 180, w: 120, h: 50, power: 0.15 },
  ];
  if (forMetal) panels.unshift({ angle: 4, bearing: -40, w: 40, h: 40, power: 2.6 });
  return studioEnvironment(pmrem, readValue(forMetal ? '--id-card-studio-metal' : '--id-card-studio'), panels, STUDIO_SIZE['id-card']);
}

/** The card's sizes the clip is built from, in world units. */
export interface ClipSizes {
  slotW: number;
  slotY: number;
  slotH: number;
  cardW: number;
  ribbonW: number;
  thick: number;
}

/**
 * The clip, in the card's own axes, as one mesh: its three parts are all the same metal and never
 * move apart, so they're drawn in one call instead of three. The ring stands steeply through the
 * slot, so half of it is under the card.
 */
export function buildClip(metal: THREE.Material, { slotW, slotY, slotH, cardW, ribbonW, thick }: ClipSizes) {
  const ringR = slotW * 0.3;
  const ringTube = Math.max(1.1, cardW * 0.0075);
  const ringTilt = rad(72);
  const ringY = slotY + slotH * 0.15;
  const ring = new THREE.TorusGeometry(ringR, ringTube, 12, 48).rotateX(ringTilt).translate(0, ringY, 0);
  // The ring's top, where the crimp hangs from, as it looks from above.
  const ringTop = ringY + ringR * Math.cos(ringTilt);

  // The crimp: a pressed steel sleeve over the strap's ends, rounded over on every side, so its
  // edges pick up the light the way stamped metal does.
  const crimpW = ribbonW * 1.08;
  const crimpH = ribbonW * 0.42;
  const crimpDepth = ribbonW * 0.1;
  const crimpRound = crimpDepth * 0.45;
  const crimpShape = roundedRect(new THREE.Shape(), crimpW, crimpH, crimpH * 0.3) as THREE.Shape;
  const crimpGeometry = new THREE.ExtrudeGeometry(crimpShape, {
    depth: crimpDepth - crimpRound * 2,
    bevelEnabled: true,
    bevelThickness: crimpRound,
    bevelSize: crimpH * 0.22,
    bevelOffset: -crimpH * 0.22,
    bevelSegments: 5,
    curveSegments: 12,
  });
  // A small eye at the bottom of the crimp links it to the ring.
  const eyeR = ringTube * 2.4;
  const crimpY = ringTop + eyeR * 1.6 + crimpH / 2;
  crimpGeometry.translate(0, crimpY, crimpRound + thick / 2 + 0.4);
  const eye = new THREE.TorusGeometry(eyeR, ringTube * 0.8, 10, 24).translate(0, crimpY - crimpH / 2 - eyeR * 0.6, thick / 2 + 1.2);

  // The extruded crimp has no index and the rings do, and merging needs them alike.
  const parts = [ring.toNonIndexed(), crimpGeometry, eye.toNonIndexed()];
  const clip = new THREE.Mesh(mergeGeometries(parts), metal);
  [ring, eye, ...parts].forEach((g) => g.dispose());
  return { clip, ringR, ringTube, crimpW, crimpH, crimpDepth, crimpY };
}

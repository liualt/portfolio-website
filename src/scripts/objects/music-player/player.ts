// The music player itself, built once: an aluminium body, the screen under black glass with the
// song drawn on it, and the white ring with its button. music-player.ts lays it on the paper,
// leans it and runs the discs.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { conform, extrudedBody, pillow } from './geometry';
import { readValue } from '../../shared/tokens';
import type { Track } from '../../../data/music';
import {
  PLAYER_BEZEL,
  PLAYER_DARK_ROUGHNESS,
  PLAYER_GLASS_ROUGHNESS,
  PLAYER_PLASTIC_ROUGHNESS,
  PLAYER_RING,
  PLAYER_ROUGHNESS,
  PLAYER_SLOT,
  SCREEN_TEXELS,
  SCREEN_TYPE,
} from '../../../config/music-player';

const rad = THREE.MathUtils.degToRad;

/** The player's width, length and thickness, and a disc's size, all in sheet px. */
export interface PlayerSizes {
  W: number;
  L: number;
  T: number;
  D: number;
}

export function buildPlayer(renderer: THREE.WebGLRenderer, { W, L, T, D }: PlayerSizes) {
  const metal = new THREE.MeshStandardMaterial({
    color: new THREE.Color(readValue('--player-metal')),
    metalness: 1,
    roughness: PLAYER_ROUGHNESS,
  });
  const plastic = new THREE.MeshStandardMaterial({ color: new THREE.Color(readValue('--player-plastic')), roughness: PLAYER_PLASTIC_ROUGHNESS });
  const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(readValue('--disc-vinyl')), roughness: PLAYER_DARK_ROUGHNESS });

  // Its lean pivots on its middle, half way up its thickness, so everything in it is built with z
  // measured from there.
  const zShift = -T / 2;
  const body = new THREE.Mesh(extrudedBody(W, L, T, zShift), metal);

  // Where things sit on the face, in the player's own y, which runs up the page from its middle.
  const fromTop = (share: number) => L / 2 - L * share;
  const bezelW = W * PLAYER_BEZEL.width;
  const bezelH = L * PLAYER_BEZEL.height;
  const bezelY = L / 2 - L * PLAYER_BEZEL.fromTop - bezelH / 2;
  const ringY = fromTop(PLAYER_RING.y);
  const ringOuter = W * PLAYER_RING.outer;
  const ringInner = W * PLAYER_RING.inner;
  const buttonR = W * PLAYER_RING.button;
  const ringEdge = W * PLAYER_RING.edge;
  const raise = T * PLAYER_RING.raise;

  // The screen: black glass with the display under it. One mesh: the glass reflects the studio,
  // and the display glows through it from an emissive texture drawn on a 2D canvas.
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = Math.ceil(bezelW * SCREEN_TEXELS);
  screenCanvas.height = Math.ceil(bezelH * SCREEN_TEXELS);
  const screenMap = new THREE.CanvasTexture(screenCanvas);
  screenMap.colorSpace = THREE.SRGBColorSpace;
  screenMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const glass = new THREE.MeshStandardMaterial({
    color: new THREE.Color(readValue('--player-glass')),
    roughness: PLAYER_GLASS_ROUGHNESS,
    emissive: 0xffffff,
    emissiveMap: screenMap,
    emissiveIntensity: 0,
  });
  const bezelGeometry = conform(new THREE.PlaneGeometry(bezelW, bezelH, 24, 4), W, T, raise * 0.4, zShift);
  bezelGeometry.translate(0, bezelY, 0);
  const bezel = new THREE.Mesh(bezelGeometry, glass);

  // The ring, the dark gap round the button, and the button.
  const ringGeometry = conform(pillow(ringInner, ringOuter, ringEdge), W, T, raise, zShift);
  const ring = new THREE.Mesh(ringGeometry, plastic);
  const gapGeometry = new THREE.RingGeometry(buttonR * 0.95, ringInner * 1.02, 64, 1);
  conform(gapGeometry, W, T, raise * 0.15, zShift);
  const slotW = D * PLAYER_SLOT.width;
  const slotLine = T * PLAYER_SLOT.line;
  const slotY = L / 2 - L * PLAYER_SLOT.fromTop;
  const slotGeometry = conform(new THREE.PlaneGeometry(slotW, slotLine, 16, 1), W, T, 0.05, zShift);
  slotGeometry.translate(0, slotY, 0);
  gapGeometry.translate(0, ringY, 0);
  const darkParts = new THREE.Mesh(mergeGeometries([gapGeometry, slotGeometry]), dark);
  const buttonGeometry = conform(pillow(0, buttonR, ringEdge * 0.8), W, T, raise * 0.6, zShift);
  const button = new THREE.Mesh(buttonGeometry, metal);
  button.position.y = ringY;

  // conform() gives every part the normals of the top it sits on. The ring and button are then
  // tipped at their edges, so they read as rounded parts standing on it.
  const tipEdges = (g: THREE.BufferGeometry, r0: number, r1: number) => {
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const tip = Math.sin(rad(40));
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const d = Math.hypot(x, y);
      const outer = d > r1 - ringEdge * 0.5;
      const inner = r0 > 0 && d < r0 + ringEdge * 0.5;
      if (!outer && !inner) continue;
      const s = (outer ? 1 : -1) * tip;
      nor.setXYZ(i, nor.getX(i) + (x / d) * s, (y / d) * s, nor.getZ(i) * Math.cos(rad(40)));
    }
  };
  tipEdges(ringGeometry, ringInner, ringOuter);
  tipEdges(buttonGeometry, 0, buttonR);
  ringGeometry.translate(0, ringY, 0);

  const root = new THREE.Group();
  const lean = new THREE.Group();
  lean.position.z = T / 2;
  lean.add(body, bezel, ring, darkParts, button);
  root.add(lean);

  // The screen's words, drawn when the song changes.
  const fontFamily = readValue('--font-ui') || 'sans-serif';
  const screenText = readValue('--player-screen-text');
  const screenArtist = readValue('--player-screen-artist');
  const backlight = readValue('--player-screen-backlight');
  /** Draw the screen for `track`, or blank with none loaded. */
  const drawScreen = (track: Track | null) => {
    const ctx = screenCanvas.getContext('2d')!;
    const s = SCREEN_TEXELS;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, screenCanvas.width, screenCanvas.height);
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, screenCanvas.width, screenCanvas.height);
    if (!track) {
      screenMap.needsUpdate = true;
      return;
    }
    ctx.scale(s, s);
    const inset = W * PLAYER_BEZEL.display;
    const dw = bezelW - inset * 2;
    const dh = bezelH - inset * 2;
    ctx.fillStyle = backlight;
    ctx.fillRect(inset, inset, dw, dh);
    const padX = W * SCREEN_TYPE.pad;
    const titleSize = W * SCREEN_TYPE.title;
    const artistSize = W * SCREEN_TYPE.artist;
    const gap = W * SCREEN_TYPE.gap;
    const block = titleSize + gap + artistSize;
    const y0 = inset + (dh - block) / 2;
    const fit = (text: string, max: number) => {
      if (ctx.measureText(text).width <= max) return text;
      let t = text;
      while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
      return `${t.trimEnd()}…`;
    };
    ctx.textBaseline = 'top';
    ctx.fillStyle = screenText;
    ctx.font = `500 ${titleSize}px ${fontFamily}`;
    ctx.fillText(fit(track.title, dw - padX * 2), inset + padX, y0);
    ctx.fillStyle = screenArtist;
    ctx.font = `400 ${artistSize}px ${fontFamily}`;
    ctx.fillText(fit(track.artist, dw - padX * 2), inset + padX, y0 + titleSize + gap);
    screenMap.needsUpdate = true;
  };

  return {
    root,
    /** The group that leans; its z is the player's height above the paper. */
    lean,
    metal,
    glass,
    button,
    ringY,
    buttonR,
    drawScreen,
    /** The font the screen is drawn in, which has to load before the first song shows right. */
    fontFamily,
  };
}

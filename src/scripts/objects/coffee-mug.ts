// Eklavya's coffee mug, as a live 3D object on the paper: a jumbo cappuccino mug in glossy navy
// with an amber glaze inside and a gold line on the lip, traced from their photos. It's full of
// cappuccino. The mug never moves, but the coffee does: a pointer crossing into the mug, a tap, or
// something knocking into it or landing on it sets it sloshing away from that side, ripples spread
// from under the pointer, and the latte art drifts with it. It settles in about two seconds.
//
// Seen from straight above, a mug is only a ring, so the things that make it read as a mug are the
// ones a photo from above has: the glossy lip catching the light, the coffee sitting below the rim
// with the rim's shadow across it, the handle, and a long shadow cast from every height of the mug
// with the handle's loop showing as a hole in it.
//
// The world is laid out like the other objects': one world unit is one CSS px of the sheet at the
// size the page opened at, the origin is the sheet's top-left corner, x runs right, y up (so the
// sheet lies at negative y), z towards the viewer, and the paper is z = 0.

import * as THREE from 'three';
import { createDeskObject } from './desk-object';
import { handleGeometry, random, turned } from './coffee-mug/geometry';
import { blurredFill, sheetCursor, sheetReady, studioEnvironment, sun as sunDirection, sunShadow, type SheetView } from './desk';
import type { Impact } from '../canvas/physics';
import { loadImage } from '../shared/images';
import { readLength, readNumber, readValue } from '../shared/tokens';
import { CANVAS_NO_PAN, SHEET_PRESS_ORDER } from '../../config/canvas';
import { STUDIO_SIZE } from '../../config/desk-objects';
import { ID_CARD_LIGHT } from '../../config/id-card';
import {
  MUG_ANTIALIAS_BELOW,
  MUG_DRIFT,
  MUG_FILL_DEPTH,
  MUG_FOAM_ROUGHNESS,
  MUG_FOAM_SHAPE,
  MUG_STIR,
  MUG_FOV,
  MUG_GLAZE_ROUGHNESS,
  MUG_GOLD_ARC,
  MUG_GOLD_ROUGHNESS,
  MUG_HANDLE,
  MUG_HANDLE_BEARING,
  MUG_INNER_SHADE,
  MUG_LANDING,
  MUG_MAX_BUFFER_PIXELS,
  MUG_MAX_PIXEL_RATIO,
  MUG_MAX_PIXEL_RATIO_TOUCH,
  MUG_METAL_STUDIO,
  MUG_PAN_QUIET,
  MUG_PROFILE,
  MUG_RIM_SHADOW,
  MUG_WALL_SHADE,
  MUG_RIPPLE,
  MUG_SHADOW,
  MUG_SLEEP,
  MUG_SLOSH,
  MUG_IMPACT,
  MUG_STAIN,
  MUG_STEP_RATE,
  MUG_STUDIO,
  MUG_TAP,
} from '../../config/coffee-mug';

interface Options {
  /** The sheet the mug stands on and how it's panned. */
  view: SheetView;
  /** Where the mug's middle stands, in rem from the sheet's top-left corner. */
  place: { x: number; y: number };
  /**
   * The coffee's surface, baked ahead of time: its own colour, unlit, with
   * how white the foam is in the alpha, from 0.5 (none) to 1.
   */
  latte: string;
}

/** Presses and hovers over these belong to them, even where the mug is underneath. */
const NOT_OURS = `${CANVAS_NO_PAN}, [data-card], dialog`;

const rad = THREE.MathUtils.degToRad;
const clamp = THREE.MathUtils.clamp;

export async function mountCoffeeMug(canvas: HTMLCanvasElement, options: Options) {
  const { view } = options;
  const [latteImage] = await Promise.all([loadImage(options.latte), sheetReady(view)]);
  const D = readLength('--mug-diameter');
  const H = readLength('--mug-height');
  const R = D / 2;
  const wall = D * MUG_PROFILE.wall;
  const lip = wall / 2;
  const footR = R * MUG_PROFILE.foot;
  const lipZ = H - lip;

  /** The outside of the wall's radius at height z, from the foot up to the lip's middle. */
  const outerAt = (z: number) => {
    const u = clamp(z / lipZ, 0, 1);
    const p = MUG_PROFILE.power;
    return footR + (R - footR) * (1 - (1 - u) ** p) ** (1 / p);
  };

  // The renderer, the frame loop, the pixel ratio and a lost graphics context are the host's. The
  // functions it calls are declared below.
  const obj = createDeskObject({
    canvas,
    view,
    name: 'coffee-mug',
    place: options.place,
    antialiasBelow: MUG_ANTIALIAS_BELOW,
    maxRatio: MUG_MAX_PIXEL_RATIO,
    maxRatioTouch: MUG_MAX_PIXEL_RATIO_TOUCH,
    maxBufferPixels: MUG_MAX_BUFFER_PIXELS,
    panQuiet: MUG_PAN_QUIET,
    fit: () => frameView(),
    step: (dt, now) => step(dt, now),
    draw: () => renderer.render(scene, camera),
    restore: () => restoreStudios(),
    adaptive: false,
    // Any ripples already running stop where they are.
    onReduced: (reduced) => {
      if (reduced) for (const r of uniforms.uRipples.value) r.w = 0;
    },
  });
  const { renderer, wake } = obj;
  const scene = new THREE.Scene();
  const makeStudios = () => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = readValue('--id-card-studio');
    const glaze = studioEnvironment(pmrem, room, MUG_STUDIO, STUDIO_SIZE['coffee-mug']);
    const metal = studioEnvironment(pmrem, readValue('--id-card-studio-metal'), MUG_METAL_STUDIO, STUDIO_SIZE['coffee-mug']);
    pmrem.dispose();
    return { glaze, metal };
  };
  let studios = makeStudios();
  scene.environment = studios.glaze.texture;
  const camera = new THREE.PerspectiveCamera(MUG_FOV, 1, 1, 10);
  scene.add(new THREE.AmbientLight(0xffffff, Math.PI * ID_CARD_LIGHT.ambient));
  const sun = new THREE.DirectionalLight(0xffffff, Math.PI * ID_CARD_LIGHT.sun);
  const light = sunDirection();
  sun.position.set(light.x, light.y, light.z);
  scene.add(sun);

  // The side, as one run of points: up the outside, over the lip, and down the inside to just under
  // the coffee. It's split where the materials change, so each part is its own turned mesh.
  const outside: THREE.Vector2[] = [];
  for (let i = 0; i <= MUG_PROFILE.samples; i++) {
    const z = (i / MUG_PROFILE.samples) * lipZ;
    outside.push(new THREE.Vector2(outerAt(z), z));
  }
  const arc = (from: number, to: number, steps: number) => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= steps; i++) {
      const a = from + ((to - from) * i) / steps;
      pts.push(new THREE.Vector2(R - lip + Math.cos(a) * lip, lipZ + Math.sin(a) * lip));
    }
    return pts;
  };
  const gold = rad(MUG_GOLD_ARC);
  const coffeeZ = H - D * MUG_FILL_DEPTH;
  const insideWall: THREE.Vector2[] = [];
  const insideSteps = 12;
  const insideBottom = coffeeZ - wall * 2;
  for (let i = 0; i <= insideSteps; i++) {
    const z = lipZ - ((lipZ - insideBottom) * i) / insideSteps;
    insideWall.push(new THREE.Vector2(outerAt(z) - wall, z));
  }
  const navyPoints = [...outside, ...arc(0, Math.PI / 2 - gold, 8).slice(1)];
  const goldPoints = arc(Math.PI / 2 - gold, Math.PI / 2 + gold, 8);
  const amberPoints = [...arc(Math.PI / 2 + gold, Math.PI, 8), ...insideWall.slice(1)];

  const glazeMaterial = new THREE.MeshStandardMaterial({ color: new THREE.Color(readValue('--mug-glaze')), roughness: MUG_GLAZE_ROUGHNESS });
  const goldMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(readValue('--mug-gold')),
    metalness: 1,
    roughness: MUG_GOLD_ROUGHNESS,
    envMap: studios.metal.texture,
  });
  const amberMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(readValue('--mug-inner-glaze')),
    roughness: MUG_GLAZE_ROUGHNESS,
    vertexColors: true,
  });

  const amberGeometry = turned(amberPoints);
  // Less of the room reaches down inside the mug, so the glaze darkens towards the coffee.
  {
    const pos = amberGeometry.attributes.position;
    const colours = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const depth = clamp((lipZ - pos.getZ(i)) / (lipZ - coffeeZ), 0, 1);
      const v = 1 - (1 - MUG_INNER_SHADE) * depth ** 1.5;
      colours.set([v, v, v], i * 3);
    }
    amberGeometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  }

  // The handle meets the wall a little inside it, so there's no seam.
  const hTop = H * MUG_HANDLE.top;
  const hBottom = H * MUG_HANDLE.bottom;
  const reach = D * MUG_HANDLE.reach;
  const handleCurve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(outerAt(hTop) - wall, 0, hTop),
    new THREE.Vector3(outerAt(hTop) + reach * 1.3, 0, hTop + H * 0.06),
    new THREE.Vector3(outerAt(hBottom) + reach * 1.25, 0, hBottom - H * 0.1),
    new THREE.Vector3(outerAt(hBottom) - wall, 0, hBottom),
  );
  const handleHalfWidth = (D * MUG_HANDLE.width) / 2;
  const handleHalfDepth = (D * MUG_HANDLE.depth) / 2;

  const mug = new THREE.Group();
  mug.add(
    new THREE.Mesh(turned(navyPoints), glazeMaterial),
    new THREE.Mesh(turned(goldPoints), goldMaterial),
    new THREE.Mesh(amberGeometry, amberMaterial),
    new THREE.Mesh(handleGeometry(handleCurve, handleHalfWidth, handleHalfDepth), glazeMaterial),
  );
  mug.rotation.z = rad(MUG_HANDLE_BEARING);
  scene.add(mug);

  // The coffee. Its radius reaches a hair into the glaze, so when it tilts its edge stays hidden
  // inside the wall instead of opening a gap.
  const coffeeR = outerAt(coffeeZ) - wall + 1.5;
  const sunDir = new THREE.Vector2(light.x, light.y);
  // With the sun straight overhead the rim casts nowhere, so the rise is kept finite.
  const sunRise = light.z / Math.max(sunDir.length(), 1e-3);
  sunDir.normalize();
  const shape = MUG_FOAM_SHAPE;
  const uniforms = {
    uSlope: { value: new THREE.Vector2() },
    uDrift: { value: new THREE.Vector2() },
    uSpin: { value: 0 },
    uTwist: { value: 0 },
    uRipples: { value: Array.from({ length: MUG_RIPPLE.count }, () => new THREE.Vector4(0, 0, 1e3, 0)) },
    uRadius: { value: coffeeR },
    uSun: { value: sunDir },
    uSunRise: { value: sunRise },
    uLip: { value: R - wall },
    uLipAbove: { value: H - coffeeZ },
  };
  const art = new THREE.Texture(latteImage);
  art.colorSpace = THREE.SRGBColorSpace;
  art.needsUpdate = true;
  const foam = new THREE.MeshStandardMaterial({ map: art });
  const ripple = MUG_RIPPLE;
  const f = (n: number) => n.toFixed(5);
  const texel = 1 / latteImage.naturalWidth;
  foam.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec2 uSlope;
        varying vec2 vSurface;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSurface = position.xy;
        transformed.z += dot(uSlope, position.xy);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec2 uSlope;
        uniform vec2 uDrift;
        uniform float uSpin;
        uniform float uTwist;
        uniform vec4 uRipples[${ripple.count}];
        uniform float uRadius;
        uniform vec2 uSun;
        uniform float uSunRise;
        uniform float uLip;
        uniform float uLipAbove;
        varying vec2 vSurface;
        const float WAVE_K = ${f((Math.PI * 2) / ripple.wavelength)};
        const float WAVE_AMP = ${f((ripple.slope * ripple.wavelength) / (Math.PI * 2))};
        const float WAVE_W2 = ${f(ripple.width * ripple.width)};

        // Every ripple: a short ring of waves running out from where it started and dying away.
        // Adds its slope to g, and to flow how far it has pushed the milk out from its middle.
        void ripples(vec2 p, inout vec2 g, inout vec2 flow) {
          for (int i = 0; i < ${ripple.count}; i++) {
            vec4 r = uRipples[i];
            vec2 d = p - r.xy;
            float dist = length(d);
            vec2 dir = d / max(dist, 1e-3);
            float x = dist - ${f(ripple.speed)} * r.z;
            float env = exp(-x * x / WAVE_W2);
            float a = r.w * WAVE_AMP * exp(-${f(ripple.fade)} * r.z) * smoothstep(0.0, ${f(ripple.wavelength)}, dist);
            g += a * env * (WAVE_K * cos(WAVE_K * x) - sin(WAVE_K * x) * 2.0 * x / WAVE_W2) * dir;
            flow += a * env * sin(WAVE_K * x) * ${f(ripple.flow)} * dir;
          }
        }

        // Where the milk now at p started out. The milk moves as a liquid, not a sticker: the slosh
        // carries the middle further than the edge, which the wall holds, and a stir turns the
        // middle further than the edge too.
        vec2 latteSource(vec2 p, vec2 flow) {
          float r2 = dot(p, p) / (uRadius * uRadius);
          float held = max(1.0 - r2, 0.0);
          float a = -(uSpin + uTwist * held);
          vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
          return q - uDrift * held - flow;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 latteSlope = uSlope;
        vec2 latteFlow = vec2(0.0);
        ripples(vSurface, latteSlope, latteFlow);
        vec2 latteUv = latteSource(vSurface, latteFlow) / (2.0 * uRadius) + 0.5;
        vec4 latteArt = texture2D(map, latteUv);
        // The baked colour is the coffee's own, unlit. Alpha is how white the foam is, from 0.5 up.
        float latteMask = clamp(latteArt.a * 2.0 - 1.0, 0.0, 1.0);
        diffuseColor.rgb = latteArt.rgb;
        // The rim's shadow: follow the light back from here and see whether it clears the lip.
        float mugAlong = dot(vSurface, uSun);
        float mugExit = -mugAlong + sqrt(max(mugAlong * mugAlong - dot(vSurface, vSurface) + uLip * uLip, 0.0));
        float mugRise = mugExit * uSunRise - (uLipAbove - dot(uSlope, vSurface));
        float mugShade = 1.0 - smoothstep(-${f(MUG_RIM_SHADOW.soft)}, ${f(MUG_RIM_SHADOW.soft)}, mugRise);
        diffuseColor.rgb *= 1.0 - ${f(MUG_RIM_SHADOW.strength)} * mugShade;
        // The wall's soft shade, on the side towards the sun like the rim's shadow, where the wall
        // stands between the coffee and the light. It fades round to nothing by the far side, and
        // it's fixed to the glaze rather than the milk, so it stays put as the foam moves.
        float wallR = max(length(vSurface), 1e-3);
        float wallGap = clamp((uRadius - wallR) / ${f(MUG_WALL_SHADE.width)}, 0.0, 1.0);
        float wallFacing = smoothstep(${f(MUG_WALL_SHADE.reach)}, 1.0, dot(vSurface / wallR, uSun));
        diffuseColor.rgb *= 1.0 - ${f(MUG_WALL_SHADE.strength)} * wallFacing * (1.0 - wallGap) * (1.0 - wallGap);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = mix(${f(MUG_FOAM_ROUGHNESS.brown)}, ${f(MUG_FOAM_ROUGHNESS.foam)}, latteMask);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // The surface's shape, in px: a slight dome, the white foam standing a hair above the brown,
        // and the meniscus, where the coffee curves up to meet the glaze. The camera looks straight
        // down without turning, so view space is world space.
        {
          vec2 p = vSurface;
          float r = max(length(p), 1e-3);
          vec2 g = latteSlope;
          g += -2.0 * ${f(shape.dome)} * p / (uRadius * uRadius);
          g += ${f(shape.meniscus)} / ${f(shape.meniscusWidth)} * exp(-(uRadius - r) / ${f(shape.meniscusWidth)}) * p / r;
          float mx = 2.0 * (texture2D(map, latteUv + vec2(${f(texel)}, 0.0)).a - texture2D(map, latteUv - vec2(${f(texel)}, 0.0)).a);
          float my = 2.0 * (texture2D(map, latteUv + vec2(0.0, ${f(texel)})).a - texture2D(map, latteUv - vec2(0.0, ${f(texel)})).a);
          g += ${f(shape.lift)} * vec2(mx, my) / (2.0 * ${f(texel)} * 2.0 * uRadius);
          normal = normalize(vec3(-g, 1.0));
        }`,
      );
  };
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(coffeeR, 96), foam);
  coffee.position.z = coffeeZ;
  scene.add(coffee);

  // The mug's shadow and the old ring stain, drawn once into one texture on the paper. The shadow
  // is the sheet's one shadow, cast from every height of the mug, so the top of the wall casts
  // furthest and softest.
  const stainAt = {
    x: Math.sin(rad(MUG_STAIN.bearing)) * R * MUG_STAIN.distance,
    y: Math.cos(rad(MUG_STAIN.bearing)) * R * MUG_STAIN.distance,
  };
  const stainR = footR * MUG_STAIN.size;
  const handleOut = outerAt(hTop) + reach * 1.3 + handleHalfWidth;
  const castFar = (z: number) => {
    const c = sunShadow(z);
    return Math.hypot(c.x, c.y) + c.blur;
  };
  // A square centred on the mug, so the camera sits straight over it and no side of the wall shows.
  const half = Math.ceil(Math.max(handleOut + castFar(hTop), R + castFar(H), Math.hypot(stainAt.x, stainAt.y) + stainR + 4) + 8);
  const paperTexture = (() => {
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
  })();
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2), new THREE.MeshBasicMaterial({ map: paperTexture, transparent: true, depthWrite: false }));
  paper.position.z = 0.05;
  paper.renderOrder = -1;
  scene.add(paper);

  // Built at the token sizes when the page opened. A later font size change scales the drawing.
  let k = 1;
  const measure = () => (k = readLength('--mug-diameter') / D || 1);
  measure();
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const at = { x: options.place.x * rem, y: -options.place.y * rem };
  for (const o of [mug, coffee, paper]) o.position.set(at.x, at.y, o.position.z);

  // The canvas: a fixed square round the mug, its shadow and the stain. The mug never moves, so the
  // box only changes with the font size or the pixel ratio.
  function frameView() {
    const side = half * 2 * k;
    const r = Math.min(obj.ratio(), obj.maxBuffer / side, Math.sqrt(obj.maxBufferPixels) / side);
    const buffer = Math.round(side * r);
    canvas.style.width = canvas.style.height = `${side}px`;
    canvas.style.transform = `translate(${(at.x - half) * k}px, ${(-at.y - half) * k}px)`;
    renderer.setPixelRatio(1);
    renderer.setSize(buffer, buffer, false);
    obj.resetBox();
    camera.aspect = 1;
    const distance = half / Math.tan(rad(MUG_FOV / 2));
    camera.position.set(at.x, at.y, distance);
    camera.near = distance - H * 2;
    camera.far = distance + H;
    camera.updateProjectionMatrix();
    return true;
  }

  // The slosh: the surface's tilt as a damped spring in two directions, pulled towards the tilt
  // the mug's own movement asks for (only while it slides in), and kicked by the pointer.
  const slope = new THREE.Vector2();
  const slopeSpeed = new THREE.Vector2();
  const lean = new THREE.Vector2();
  const omega = Math.PI * 2 * MUG_SLOSH.frequency;
  const ripples = uniforms.uRipples.value;
  let nextRipple = 0;
  // The stir: how far the milk has turned and how fast it's turning. A pointer drawn round the
  // coffee drags it round. The turn stays where it stops, as a stirred cup does.
  let spin = 0;
  let spinSpeed = 0;
  const kick = (dx: number, dy: number, strength: number) => {
    if (obj.reduced()) return;
    const l = Math.hypot(dx, dy);
    if (!l) return;
    slopeSpeed.x += (dx / l) * strength;
    slopeSpeed.y += (dy / l) * strength;
  };
  const addRipple = (x: number, y: number, strength = 1) => {
    // Ripples move the surface and push the milk about, so they're motion too.
    if (obj.reduced() || Math.hypot(x, y) > coffeeR) return;
    ripples[nextRipple].set(x, y, 0, strength);
    nextRipple = (nextRipple + 1) % ripples.length;
  };

  // Sliding in with the opening: the canvas is moved by a CSS transition, so its real position is
  // read each frame and its slowing down tips the coffee forwards.
  let sliding = false;
  let slide = { x: NaN, v: NaN, t: 0 };
  const slideX = () => {
    const t = getComputedStyle(canvas).translate;
    return t && t !== 'none' ? parseFloat(t) / k : 0;
  };
  canvas.addEventListener('transitionrun', (e) => {
    if (e.propertyName !== 'translate') return;
    sliding = true;
    slide = { x: NaN, v: NaN, t: 0 };
    wake();
  });
  const stopSliding = (e: TransitionEvent) => {
    if (e.propertyName !== 'translate') return;
    sliding = false;
    obj.resetBox();
    lean.set(0, 0);
    wake();
  };
  canvas.addEventListener('transitionend', stopSliding);
  canvas.addEventListener('transitioncancel', stopSliding);

  function readSlide(now: number) {
    const x = slideX();
    if (Number.isNaN(slide.x)) {
      slide = { x, v: NaN, t: now };
      return;
    }
    const dt = (now - slide.t) / 1000;
    if (dt <= 0) return;
    const v = (x - slide.x) / dt;
    // The first speed comes from nowhere: the mug arrives already moving, as if slid across, so only
    // its slowing down counts.
    if (!Number.isNaN(slide.v)) {
      const a = (v - slide.v) / dt;
      // A cup slowing to the right tips its coffee up on the right: the tilt is minus the
      // acceleration over gravity.
      lean.set(clamp((-a / MUG_LANDING.gravity) * MUG_LANDING.gain, -MUG_SLOSH.max, MUG_SLOSH.max), 0);
    }
    slide = { x, v, t: now };
  }

  function step(dt: number, now: number) {
    // While it slides in, the canvas's place on screen is read fresh each frame and not kept, so
    // hovers afterwards aren't measured against where the canvas was partway through the slide.
    if (sliding) {
      obj.resetBox();
      readSlide(now);
    }
    const h = 1 / MUG_STEP_RATE;
    for (let t = 0; t < dt; t += h) {
      const s = Math.min(h, dt - t);
      const ax = -omega * omega * (slope.x - lean.x) - 2 * MUG_SLOSH.damping * omega * slopeSpeed.x;
      const ay = -omega * omega * (slope.y - lean.y) - 2 * MUG_SLOSH.damping * omega * slopeSpeed.y;
      slopeSpeed.x += ax * s;
      slopeSpeed.y += ay * s;
      slope.x += slopeSpeed.x * s;
      slope.y += slopeSpeed.y * s;
    }
    const l = slope.length();
    if (l > MUG_SLOSH.max) {
      slope.multiplyScalar(MUG_SLOSH.max / l);
      slopeSpeed.multiplyScalar(0.5);
    }
    if (obj.reduced()) {
      slope.set(0, 0);
      slopeSpeed.set(0, 0);
    }
    let rippling = false;
    for (const r of ripples) {
      if (r.z >= MUG_RIPPLE.life) continue;
      r.z += dt;
      if (r.z < MUG_RIPPLE.life) rippling = true;
      else r.w = 0;
    }
    spinSpeed *= Math.exp(-MUG_STIR.friction * dt);
    if (obj.reduced() || Math.abs(spinSpeed) < MUG_STIR.sleep) spinSpeed = 0;
    spin += spinSpeed * dt;
    uniforms.uSpin.value = spin;
    uniforms.uTwist.value = spinSpeed * MUG_STIR.twist;
    uniforms.uSlope.value.copy(slope);
    uniforms.uDrift.value.copy(slope).multiplyScalar(MUG_DRIFT);
    const still = slope.length() < MUG_SLEEP && slopeSpeed.length() < MUG_SLEEP * omega && lean.lengthSq() === 0 && !spinSpeed;
    if (still) {
      slope.set(0, 0);
      slopeSpeed.set(0, 0);
      uniforms.uSlope.value.set(0, 0);
      uniforms.uDrift.value.set(0, 0);
    }
    return !still || rippling || sliding;
  }

  // The pointer, in the mug's own coordinates: world px from its middle, y up.
  const toMug = (e: { clientX: number; clientY: number }) => {
    const r = obj.box();
    return {
      x: ((e.clientX - r.left) / r.width - 0.5) * half * 2,
      y: (0.5 - (e.clientY - r.top) / r.height) * half * 2,
    };
  };
  const over = (p: { x: number; y: number }) => Math.hypot(p.x, p.y) <= R;
  let inside = false;
  // The mug doesn't open or move, so it shows the plain arrow instead of the sheet's grab hand.
  const setCursor = sheetCursor(view.viewport);
  let lastRipple: { x: number; y: number } | null = null;
  let lastPoint: { x: number; y: number } | null = null;

  obj.pointer.on('move', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || obj.quiet()) return;
    const p = toMug(e);
    const free = view.viewport.contains(e.target as Node) && !(e.target as Element).closest(NOT_OURS);
    const now = free && over(p);
    if (now && !inside) {
      // Coming in over the rim pushes the coffee away from that side.
      kick(-p.x, -p.y, MUG_SLOSH.enter);
      lastRipple = null;
      lastPoint = null;
    }
    if (now !== inside) setCursor(now ? 'default' : null);
    inside = now;
    if (!now) return;
    // Moving round the middle stirs: the turn this move makes about the middle, eased near the
    // middle, where a small move would otherwise make a big turn.
    if (lastPoint && !obj.reduced()) {
      const turnBy = (lastPoint.x * p.y - lastPoint.y * p.x) / (p.x * p.x + p.y * p.y + (R * 0.4) ** 2);
      spinSpeed = clamp(spinSpeed + turnBy * MUG_STIR.gain, -MUG_STIR.max, MUG_STIR.max);
    }
    lastPoint = p;
    if (!lastRipple || Math.hypot(p.x - lastRipple.x, p.y - lastRipple.y) >= MUG_RIPPLE.spacing) {
      addRipple(p.x, p.y);
      lastRipple = p;
    }
    wake();
  });
  view.viewport.addEventListener('pointerleave', () => {
    inside = false;
    setCursor(null);
  });

  // A tap sloshes it too. The press isn't taken, so a drag that starts on the mug still pans.
  let press: { id: number; x: number; y: number; t: number } | null = null;
  obj.press(SHEET_PRESS_ORDER.coffeeMug, (e) => {
    if (e.defaultPrevented || e.button !== 0 || (e.target as Element).closest(NOT_OURS)) return;
    if (!over(toMug(e))) return;
    // The press may become a pan, and the sheet's grabbing hand should show for it. The arrow
    // comes back on the next plain move over the mug.
    inside = false;
    setCursor(null);
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  });
  obj.pointer.on('up', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const tap = Math.hypot(e.clientX - press.x, e.clientY - press.y) < MUG_TAP.distance && performance.now() - press.t < MUG_TAP.time;
    press = null;
    if (!tap) return;
    const p = toMug(e);
    // A tap near the middle has no side to push from, so it pushes from the pointer's last side.
    if (Math.hypot(p.x, p.y) < R * 0.15) kick(1, 0, MUG_SLOSH.tap);
    else kick(-p.x, -p.y, MUG_SLOSH.tap);
    addRipple(p.x, p.y, 1.4);
    wake();
  });
  obj.pointer.on('cancel', () => (press = null));

  // A disc, the ID card or a print hitting the side or landing on the rim sloshes the coffee away
  // from where it hit, and a ripple starts at the coffee's edge on that side.
  view.sheet.addEventListener('desk-impact', (e) => {
    const { x, y, strength } = (e as CustomEvent<Impact>).detail;
    const p = { x: (x - options.place.x) * rem, y: -(y - options.place.y) * rem };
    const d = Math.hypot(p.x, p.y);
    if (d < 1e-6) kick(1, 0, strength * MUG_IMPACT.slosh);
    else {
      kick(-p.x, -p.y, strength * MUG_IMPACT.slosh);
      const edge = Math.min(d, coffeeR * MUG_IMPACT.edge) / d;
      addRipple(p.x * edge, p.y * edge, strength * MUG_IMPACT.ripple);
    }
    wake();
  });

  // Only a change of font size resizes the mug. The observer also reports once when it starts and
  // on every window resize, and remaking the buffer then would clear it and draw it again for
  // nothing, since setting a canvas's size reallocates it even when the size is the same.
  new ResizeObserver(() => {
    const was = k;
    measure();
    if (k !== was) obj.remake();
  }).observe(document.documentElement);

  // A lost graphics context comes back with the studio reflections blank, so they're drawn again.
  const restoreStudios = () => {
    studios.glaze.dispose();
    studios.metal.dispose();
    studios = makeStudios();
    scene.environment = studios.glaze.texture;
    goldMaterial.envMap = studios.metal.texture;
    goldMaterial.needsUpdate = true;
  };

  frameView();
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);
  await obj.start();
}

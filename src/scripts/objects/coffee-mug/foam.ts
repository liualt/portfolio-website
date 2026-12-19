// The coffee's surface: the baked latte art on a disc, moved in its shader the way a liquid moves.
// The slosh tilts the surface and carries the milk further at the middle than at the wall, a stir
// turns it, and taps send rings of ripples out. The rim's shadow and the wall's shade are worked
// out per pixel, so they stay put while the foam moves under them. coffee-mug.ts drives the
// uniforms.

import * as THREE from 'three';
import { MUG_FOAM_ROUGHNESS, MUG_FOAM_SHAPE, MUG_RIM_SHADOW, MUG_RIPPLE, MUG_WALL_SHADE } from '../../../config/coffee-mug';

interface FoamOptions {
  /** The baked surface: the coffee's own colour, unlit, with how white the foam is in the alpha. */
  latte: HTMLImageElement;
  /** The coffee's radius. */
  radius: number;
  /** The direction the sunlight comes from. */
  sun: { x: number; y: number; z: number };
  /** The inside of the lip: its radius, and how far it stands above the coffee. */
  lip: number;
  lipAbove: number;
}

export function foamMaterial({ latte, radius, sun, lip, lipAbove }: FoamOptions) {
  const sunDir = new THREE.Vector2(sun.x, sun.y);
  // With the sun straight overhead the rim casts nowhere, so the rise is kept finite.
  const sunRise = sun.z / Math.max(sunDir.length(), 1e-3);
  sunDir.normalize();
  const shape = MUG_FOAM_SHAPE;
  const uniforms = {
    uSlope: { value: new THREE.Vector2() },
    uDrift: { value: new THREE.Vector2() },
    uSpin: { value: 0 },
    uTwist: { value: 0 },
    uRipples: { value: Array.from({ length: MUG_RIPPLE.count }, () => new THREE.Vector4(0, 0, 1e3, 0)) },
    uRadius: { value: radius },
    uSun: { value: sunDir },
    uSunRise: { value: sunRise },
    uLip: { value: lip },
    uLipAbove: { value: lipAbove },
  };
  const art = new THREE.Texture(latte);
  art.colorSpace = THREE.SRGBColorSpace;
  art.needsUpdate = true;
  const foam = new THREE.MeshStandardMaterial({ map: art });
  const ripple = MUG_RIPPLE;
  const f = (n: number) => n.toFixed(5);
  const texel = 1 / latte.naturalWidth;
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
  return { material: foam, uniforms };
}

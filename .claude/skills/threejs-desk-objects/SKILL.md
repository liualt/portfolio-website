---
name: threejs-desk-objects
description: Lessons from building the 3D objects that lie on the canvas paper (ID card, music player, mug, Figma badge). Use before adding a new 3D object, and whenever you model, light, texture, animate, debug or speed up an existing one, even for a small tweak to its colour, gloss, shadow, drag or throw. Covers what the shared code already does, the look settings that match Figma exports, and the mistakes that cost the most time.
---

# 3D objects on the sheet

## Start from the code

- `src/scripts/objects/desk-object.ts` is the shared host. It owns the renderer, pixel ratio, buffer limits, frame loop, adaptive resolution, pinch handling, lost context and the still-picture hook. Use it. Don't write a second renderer setup.
- `src/scripts/objects/desk.ts` has the helpers: `addDeskLight`, which lights a scene like every other object, `createStudios`, which draws the reflection rooms and returns the function that redraws them after a lost context, `blurredFill`, the sun and its shadow, `shadowMesh` and `TurningShadow` for pre-drawn shadows, `onSheetPress`, which decides who gets a press when objects overlap, `onSheetResize`, which runs a callback when the sheet changes size, and `wrap`, which wraps an angle to -π..π.
- Load textures with `loadImage` from `src/scripts/shared/images.ts`. `scripts/canvas/desk-objects.ts` fetches each object's textures alongside its code, and the object gets the same decoded image. List a new object's textures there.
- An object that can be thrown builds on three shared files: `view-box.ts` keeps the canvas a box round the object and maps pointers onto the paper, `drag.ts` picks up, carries and throws (`throwSpeed`, `lean`, `hoverLean`, `stepSprings`, `land`), and `glide.ts` slides it after a throw.
- Put a new object's meshes and textures in its parts folder (the layout is in `notes/idea-board.md`) and keep the main file for behaviour.
- Copy the closest existing object and change it. The ID card has the strap physics, the music player has metal and an instanced disc stack, the badge has enamel.

## Before writing code

- Ask Eklavya for the artwork as an image or SVG and put it in `designs/<object>/`. Eklavya rejected the hand-drawn first ID card on sight.
- Ask how the object rests (flat or standing) and what a drag does. Asking both up front avoids a rebuild.
- Look at photos of the real object before choosing a material. A generated weave and sheen on the lanyard turned out to be the wrong material entirely.

## The look

- Tone mapping stays off and the output is sRGB. Ambient light at π × 0.6 plus the sun at π × 0.46 (`DESK_LIGHT`, set by `addDeskLight`) adds up to π, which renders a texture in exactly its own colour, so prints match the Figma export. Every tone curve shifted the colours, the near-blacks most. Don't add tone mapping or post-processing to fix a look.
- Colour canvas textures need `colorSpace = SRGBColorSpace`. Data maps (roughness, anisotropy, normal) stay at `NoColorSpace`.
- Reflections come from rooms built with `createStudios`, made once with `PMREMGenerator.fromScene`. Printed objects get a near-black room, so a flat object reflects dark and keeps its colour, and a tilted one catches a soft box. A grey room with bright strips washed the card white.
- Metal needs its own brighter room, passed as the material's `envMap`. At a grazing angle metal shows the room's colour, so anodised blue needs a blue room or its sides go black. To match a photo, raise a soft box's power. `color` can't go past 1. `envMapIntensity` only scales a material's own `envMap`. For `scene.environment` use `scene.environmentIntensity`.
- Use `MeshStandardMaterial`. Clearcoat looked the same from above at twice the cost. A normal map on smooth plastic read as speckle, then as hammered metal.
- Put a print on its own flat `ShapeGeometry` face just above the extruded body so it never wraps round the bevel.
- Shadows are pre-drawn textures that read the CSS shadow tokens, from a contact shadow at rest to `--shadow-lifted` when picked up. Each texture stops where its blur fades out, and soft ones get fewer pixels (`SHADOW_RASTER`). Size the canvas room from a shadow's `reach`, not a fixed margin: the transparent rest of a quad is still blended on every frame. A live shadow map costs a second pass every frame. If one is ever needed, use `PCFShadowMap`. `PCFSoftShadowMap` is deprecated and only logs a warning.
- Feather soft boxes and shadows with `blurredFill`. Safari ignores `ctx.filter`.

## Movement

- Leaning towards the pointer on hover is the one cue that sells an object as 3D, because the light moves across it.
- Convert drag speed into the object's own axes before leaning, or it leans sideways once rotated. Let the speed fade with time, or an object held still stays leaned.
- A leaning object must rise by its lowest corner's depth (`clearance` in `figma-badge.ts` and `music-player.ts`), or the shadow floor cuts a hard line across it.
- Keep the grab offset so the object doesn't jump to centre under the pointer. Take the throw speed from the pointer's last ~80 ms, not from the physics.
- Held off-centre, turn the object a little each step towards trailing the hand. Snapping the angle made it twitch, and carrying the speed over made it whirl.
- Straps (see `id-card/lanyard.ts`, and `id-card/strap.ts` for the ribbon mesh and its edge roll): the tape goes slack instead of pushing, bending is limited by angle at each joint, it springs back only while pulled, and it rolls onto its edge where it curves. The edge roll was Eklavya's idea and it's what made the strap look real. Physics engines add tens to hundreds of KB and none gave a good strap.
- Reduced motion snaps the springs and drops lean, throw and strap momentum.

## Traps that already bit

- Clamp the frame delta to at least 0. A frame's timestamp can come before the `wake()` that asked for it.
- The canvas is a box round the object, never sheet-sized. A sheet-sized buffer is more than a GPU will allocate, and a fixed large square made a 14M-pixel buffer on a DPR 3 phone.
- The canvas has `pointer-events: none`. Presses go through `onSheetPress`, and pointer positions map through `getBoundingClientRect()`, because the sheet is scaled by `--canvas-scale`.
- A texture or map added to a material after its first render stays invisible until `material.needsUpdate = true`.
- Loading a heavy debug page with `?zoom=2` froze the tab.

## After every change

- If size, colour, position or layout changed, remake the object's still picture with the tool in `scratch/`. Otherwise the opening shows the old look and then jumps. The card's picture differs by about 0.1% of pixels from run to run, because its first live frames depend on timing, so compare renders with that in mind.
- Numbers go in `src/config/` and colours, lengths and shadows go in `tokens.css`. `npm run check` fails on raw hex.
- To check colour, take a headless screenshot (command in `AGENTS.md`) and compare sampled pixels with the source art. That's how the tone-mapping shift was found. Use Chrome only to check a drag or a throw. For a 375px check, set the canvas width in its style, because the window manager ignores `resize_window`.
- Budget, measured on the ID card: about 0.8 ms median per drawn frame on desktop, 5 draw calls, nothing drawn at rest. A new object that costs much more needs a reason.

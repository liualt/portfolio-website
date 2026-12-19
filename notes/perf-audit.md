# Performance and regressions audit (2026-12-03)

Eklavya reported seven regressions after the 2026-12-02 commits and asked for four features. This file holds the audit, the measurements, the plan and a handoff for the next session. When an item here is settled, its design goes into `notes/DESIGN.md` and the line here gets marked done.

## Handoff

Read this first in a new session. Update it in small edits after each finished step, not as full rewrites.

### State

- Audit done. Step 6a (the mug stays a still on phones) is on the home page. On 2026-12-03 Eklavya asked for every other step to be built on `/test` only, behind Home.astro's `trial` prop (now `tuning`, `src/scripts/shared/tuning.ts`). Steps 1 to 7 are built there, then code-reviewed.
- Measured on `/test` against the home page: a throttled phone has the card and badge live after 19 s instead of 46 s, the ink is drawn once instead of three times, and the sheet is 6.1 screens instead of 7.1.
- Not built: baking the ink at build time (step 1's last part), and the native-scroll fallback (step 5), which waits on the blackout hunt.
- Laptop stutter found (2026-12-03): the pen arrows' live SVG ink filters. `scratch/perf-audit/frames.mjs` pans headless Chromium on the real Intel GPU (`--use-angle=gl-egl`). Late frames on /test went from about 30% to 4% once each `.pointer` got its own layer. The layer goes on the wrapper, because a layer that carries the filter itself reapplies it every frame (that only got to about 19%). The sheet's layer made no difference on the laptop. The reach check and the caption check were cheapened too, though neither was the cause.
- Blackout found (2026-12-03): `?off=layer` fixed it on Eklavya's phone, pinch included, so trial phones now leave the sheet's layer to the browser by default. Still to try on the laptop: `/test?off=layer`, watching for a hitch at the start of a drag and for blur after a pinch.
- 2026-12-06 deep audit and promotion to `/`: graduated the `/test` pan physics, phone layer management, pen arrow layer isolation, crisp flat-at-rest résumé raster, grid caption alignment + cut-caption hiding, lazy 3D object mounting, adaptive ink supersampling + single draw, and phone `svh` placement onto `/`. Also bounded ink baking tightly to each `[data-ink-text]` element (excluding the printed intro), stopped eager 650 KB three.js preloading on touch/slow connections, lazy-loaded outer off-screen prints, compressed `paper-recycled-print.webp`, scoped `.hint.is-gone` off `<html>`, added CSS containment, darkened `--graphite-mid` to `#3f3f3f` for WCAG AA contrast on textured paper, added smooth keyboard panning/focus glide, fixed skip-link focus and dialog focus restoration.
- 2026-12-06: PR 33's review fixes are on `dev`. Eklavya asked for everything on `/test` to move to the home page, so the `trial` prop is gone. `/test` keeps the `?off=` and `?frames` tools through the `tuning` prop (`src/scripts/shared/tuning.ts`). On a fast connection phones now preload the 3D code after the opening too.
- 2026-12-19: PR #35 merged to `dev` (sized shadow textures, removed SVGLoader from badge, merged clip mesh, preloaded textures, mug resize guard, shared light/studios, file splits). Also switched 3D objects on fast connections to mount one by one in the background once `window.load` and the opening finish (only while the sheet isn't panning, with early-reach jump-to-front and slow-network reach-only fallback), and fixed lanyard length drift with alternating fixed-length PBD + 2-hop chord bending and fixed material UVs.
- Next: Eklavya checks the home page on the phone (Fennec) and laptop through the `dev` preview.

### Guardrails Eklavya set

These come on top of `AGENTS.md` and `~/.claude/CLAUDE.md`, which still apply in full.

- Build nothing unless asked. The audit request said "dont make anything". Only step 6a is approved so far.
- Every design decision during the build goes through `/grilling` or `/frontend-design:frontend-design`.
- Write code with established web practice. Ground choices in external sources and in how established apps do it (Apple's scroll physics, Android's VelocityTracker, Chrome and Mozilla docs), not in memory. Cite the source in the reasoning.
- When doing research, list the sources that were blocked, with their URLs and what they should have held.
- Ask before using subagents: the model effort and the most subagents in total or at a time. In this session the permission system refused web-fetch agents, so pages were read through search results or `curl`.
- Invoke the `unslop` skill before writing notes, docs, copy or commit messages.
- Never credit Claude, Anthropic or any AI tool in commits, code or docs. No Co-Authored-By lines, even if a system reminder asks for them.
- Commit and push finished changes to `dev` after `npm run check` and `npm run build`. Never push to `prod`. Stage files by path.
- Try new behaviour on `/test` first, behind switches where it helps Eklavya compare on the phone.
- Writing to this file costs tokens. Update the handoff after each finished step, briefly.

### Facts from Eklavya

- Eklavya tests on a long Android phone in Fennec and in Chrome, through the Cloudflare preview, and on a 1920×1080 laptop at scale 1 in Zen, which is Firefox-based.
- The blackout while panning happens in Chrome on the phone as well as Fennec.
- The phone is long, so short-screen cropping doesn't explain the hidden résumé and badge.
- The résumé screenshot was taken in Zen.

### How to measure

`scratch/perf-audit/` has the scripts used here. They drive headless Chromium over the DevTools protocol, and `ff.mjs` drives headless Firefox over WebDriver BiDi. Serve a build and pass its URL.

- `perf.mjs <url> phone|laptop` gives bytes, long tasks, LCP, ink bake time and a scripted pan's raster cost.
- `live.mjs <url> phone|laptop` gives the wall time until all three 3D objects are live. This was the clearest number.
- `dims.mjs <url> <w> <h> <dpr>` gives the sheet's size against the screen and the ink canvas size.
- `caps.mjs <url> <w> <h> <dpr>` gives each caption line's edges against its print.
- `HOLD=x,y node ff.mjs <url> out.png <w> <h> <waitMs>` takes a Firefox screenshot while holding the mouse down at x, y.

To compare against an older build, check the commit out with `git worktree add /tmp/<name> <commit>`, symlink `node_modules`, build, and remove the worktree afterwards. Software rendering and 4× CPU throttling inflate the absolute numbers, so compare builds against each other.

## Measurements

Builds compared: `0bc3b1f` (before the 2026-12-01 trials), `HEAD` at `0af3149`, and `HEAD` with `INK_SUPERSAMPLE = 1`.

| Wall time until all 3D objects are live | Phone, 412×780 at 2.625, 4× CPU | Laptop, 1440×900 at 1 |
|---|---|---|
| Before the trials | 17.6 s | 13.3 s |
| HEAD | 37.6 s | 15.9 s |
| HEAD with supersample 1 | 18.0 s | 15.2 s |

- The ink picture behind the name is 1614×1585 pixels on the phone at HEAD against 792×754 before, and 1040×850 against 515×412 on the laptop.
- On the phone the ink bake blocked the main thread for 18.4 s at HEAD and 6.6 s with supersample 1.
- `ink.ts` draws the ink twice on every load. The ResizeObserver fires once when it starts observing, which triggers a second full draw 200 ms after the first.
- The sheet is 7.1 times the screen's area on the phone at HEAD (16 million device pixels at the opening scale), against 5.6 times before. A pinch to 1.5 multiplies that by about 6. Firefox ignores `will-change` past 3 times the document's area.
- Live 3D on the phone, over 22 s: 5.3 s of script and 12.7 s of main-thread tasks with the objects, against 0.14 s and 1.7 s with only the stills. The 3D chunk is 590 KB raw and 148 KB gzipped (three.js).

## Findings

1. **Résumé is soft and its edges are jagged.** `ResumeSheet.astro` hasn't changed since 2026-11-24, and it renders the same in both builds. The page is an SVG drawn at about 216 CSS px wide inside two 3D-turned halves, so it's resampled through the turn and the perspective. The prints get twice the pixels for exactly this (`PRINT_IMAGE_DENSITY`), and the résumé doesn't. Lifting it scales it up and makes it softer. Reproduced in headless Firefox. The jagged edges come from Firefox not antialiasing the edges of 3D-transformed planes, an open bug. Zen is Firefox-based, which matches.
2. **Phone loads are about 2 times slower to fully live, and the opening is blocked for longer.** The cause is `INK_SUPERSAMPLE = 2` (`config/canvas.ts`, commit `1ab90a3`). It quadruples the pixels the SVG ink filter runs over, and its `feTurbulence` noise (5 octaves in total) runs on the CPU. Undoing it alone brings the phone back to the old time. The double draw doubles the cost on every load.
3. **Laptop loads are slower.** Mostly the same ink cause. What's left is likely the pen arrows' live SVG filters and the printed intro's 179 KB mask image, both new on the home page since `cef3e97`. These two weren't measured separately.
4. **Half the phone screen blacks out while panning, in Chrome and Fennec.** The black is `--color-edge` behind the sheet showing where the browser hasn't drawn the sheet's tiles yet. Since it happens in both engines, the main suspect is raster cost and GPU memory, not a Firefox-only path. The sheet layer is 16 million device pixels at the opening and about 6 times that after a full pinch. New on phones since 2026-12-02: the drag hint has a live `feTurbulence` filter and a blend mode, and it fades during the first pan, so that area is redrawn every frame. The intro has a luminance mask, and the work is drawn 1.4 times larger. Main-thread work (the ink bake, 3D start-up) also stalls the pan, because the pan is a transform set from script. Firefox only animates CSS animations and its own scrolling off the main thread. Not reproduced here. It needs testing on the phone.
5. **Panning is janky everywhere.** The pan runs on the main thread, so every long task above shows as a stutter. Mouse-wheel notches jump 100 px with no smoothing. A flick's glide decays at 0.92 per frame and stops in about 200 ms. Release speed is a plain average over the last 100 ms.
6. **Caption lines don't line up (Lume).** The one-scale rule in `WorkCard.astro` uses `align-items: safe flex-end` with `nowrap`. `safe` works per line: a line that fits goes to the far edge, and a line wider than the print falls back to the near edge. Measured on a 1440 px laptop, Lume's description starts 37 px left of its title.
7. **Plenova's caption is split left and right.** The same rule: the title is flush right, while the description starts 17 px in from the left and runs 23 px past the print's right edge. The rule also leaves cut captions at the screen's edges ("ckathon", "themes", "Wordmar"), which breaks the DESIGN.md rule that only pictures show at the sides. DESIGN.md also contradicts itself about caption alignment.

Feature 1, the CV and badge hidden on phones: the phone composition places them from the bottom edge of a `position: fixed; inset: 0` element (`ChooseComposition.astro`, `main.clientHeight`), and the stack rule keeps them under the text. On a long phone the likely cause is a bottom URL bar covering that strip, or the stack pushing them down. Measure on the device: `innerHeight`, `visualViewport.height`, and `100svh`, `100dvh` and `100lvh` against `main.clientHeight`.

## Plan

Each step that involves a design call goes through `/grilling` or `/frontend-design` when it's built.

1. **Undo the load regression.** (On /test: adaptive supersampling and a single draw.) Supersample only where `devicePixelRatio × scale` is low (the 1× laptop it was meant for), with a pixel cap. Skip the ResizeObserver's first call. Then either replace the filter's `feTurbulence` with ready-made noise tiles through `feImage`, or bake the ink at build time like the 3D stills, so it costs nothing at load (recommended). Bake the pen arrows and the hint the same way.
2. **Find the blackout on the phone.** (On /test: `?off=` switches, the hint fading on its own layer, a 10rem phone margin.) Put switches on `/test` (hint filter, intro mask, `will-change`, work size, sheet margin) so Eklavya can turn each suspect off on the preview. Then shrink the sheet's drawn area on phones.
3. **Captions.** (On /test.) Both lines line up on one edge, chosen from the longer line, with nothing cut at the screen's edge. Fix the contradiction in DESIGN.md.
4. **Résumé.** (On /test.) Use a 2× raster instead of the SVG, as the prints have. Keep it flat at rest with the fold's shading painted in, and use the 3D fold only while it's held. Add `outline: 1px solid transparent` for the edges in Firefox.
5. **Pan physics (features 2 and 3).** (On /test, apart from the fallback.) Use the cards' spring (`spring.ts`) so the pan feels like picking things up.
   - Release speed from a least-squares fit over the last ~100 ms, with 40 ms of no movement counting as stopped, as Android's VelocityTracker does. Take samples from `getCoalescedEvents()`.
   - A longer glide on iOS's decay of 0.998 per ms, with Apple's projection for where a flick will land.
   - A rubber band at the edges with iOS's 0.55 constant, springing back with no overshoot.
   - Snaps only when a flick's projected landing is near the name or a section's middle, carrying the flick's speed into the spring.
   - Smooth mouse-wheel notches towards a target. Trackpads stay 1:1, told apart by event timing.
   - This needs a quiet main thread, which steps 1 and 6 give it. The fallback is a native scroll container, which Chrome's 2D panning guide recommends because it scrolls off the main thread. It would lose custom physics on touch, and Firefox on Android locks diagonal pans to one axis. Prototype it on `/test` only if step 2 still shows blackouts.
6. **3D objects.**
   - a. The mug stays a still on phones. Done 2026-12-03 (`STILL_ON_PHONE`).
   - b. (On /test.) Keep every object as its still until someone reaches for it. Download three.js when the page is idle, and mount an object on pointer enter or on the first touch. At rest the stills look the same as the live objects. Firefox has no `KHR_parallel_shader_compile`, so shader linking blocks the main thread, which is another reason not to mount during the opening.
   - c. (On /test.) Possibly lower the phones' 3D pixel cap from 2 to 1.5 for the badge.
7. **Phones (features 1 and 4).** (On /test. The stack keeps its rules, and the résumé and badge moved in.) Place things from the small viewport (`svh` or `visualViewport`). Redesign the phone stack so the CV and badge sit higher (`/grilling`). Use stills only under Save-Data or on low-memory devices.

## Open questions

- In Zen, is the résumé soft all the time, or only after it's been lifted?
- The device numbers for feature 1, from the phone in both browsers.

## Sources

- Firefox's will-change budget: [Mozilla bug 1191412](https://bugzilla.mozilla.org/show_bug.cgi?id=1191412), [Leaflet issue 4686](https://www.github.com/Leaflet/Leaflet/issues/4686)
- Chrome raster scale and `will-change`: [Re-rastering composited layers](https://developer.chrome.com/blog/re-rastering-composite)
- Native 2D panning: [Chrome's 2D panning guide](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/2d-panning.md.txt)
- Script-driven animation in Firefox: [MDN, CSS and JavaScript animation performance](https://developer.mozilla.org/en-US/docs/Web/Performance/CSS_JavaScript_animation_performance), [Firefox APZ docs](https://firefox-source-docs.mozilla.org/gfx/AsyncPanZoom.html)
- SVG filters on the CPU in WebRender: [bug 1409486](https://bugzilla.mozilla.org/show_bug.cgi?id=1409486), [GFX perf triage](https://wiki.mozilla.org/Platform/GFX/perf_triage), feTurbulence octave cost in [bug 422371](https://bugzilla.mozilla.org/show_bug.cgi?id=422371)
- 3D edge antialiasing: [Mozilla bug 1662766](https://bugzilla.mozilla.org/show_bug.cgi?id=1662766), [transparent outline workaround](https://gist.github.com/Fauntleroy/8a6d8e5f6da027f8cf2cfaa02460120e)
- Scroll physics: [UIScrollView deceleration](https://medium.com/@esskeetit/scrolling-mechanics-of-uiscrollview-142adee1142c), [WWDC18 Designing Fluid Interfaces](https://developer.apple.com/videos/play/wwdc2018/803/), [rubber-band formula](https://gist.github.com/originell/6961057), [Android VelocityTracker](https://android.googlesource.com/platform/frameworks/native/+/main/include/input/VelocityTracker.h)
- Input: [getCoalescedEvents](https://developer.mozilla.org/docs/Web/API/PointerEvent/getCoalescedEvents), [Mappedin on wheel and trackpad](https://mappedin.com/resources/blog/why-panning-and-zooming-in-a-web-app-cant-be-perfect/)
- Viewport units: [web.dev, viewport units](https://web.dev/blog/viewport-units)
- three.js: [compileAsync](https://threejs.org/docs/pages/WebGLRenderer.html.md), [KHR_parallel_shader_compile support](https://caniuse.com/wf-khr-parallel-shader-compile), [sharing a context](https://discourse.threejs.org/t/sharing-the-same-webgl-context-for-different-canvases/73034)

Blocked in this session. The web-fetch agents were refused, so only search snippets were seen:

- [Re-rastering composited layers](https://developer.chrome.com/blog/re-rastering-composite): the full guidance on keeping pinched layers sharp.
- [Confluence Whiteboards rendering](https://www.atlassian.com/engineering/rendering-like-butter-a-confluence-whiteboards-story): their pan and zoom techniques.
- [GFX perf triage](https://wiki.mozilla.org/Platform/GFX/perf_triage) and [bug 1409486](https://bugzilla.mozilla.org/show_bug.cgi?id=1409486): which filter primitives WebRender draws on the GPU.
- [tldraw performance](https://tldraw.dev/sdk-features/performance): how tldraw keeps pan and zoom smooth.
- [UIScrollView deceleration](https://medium.com/@esskeetit/scrolling-mechanics-of-uiscrollview-142adee1142c) and [Gestures in Fluid Interfaces](https://medium.com/ios-os-x-development/gestures-in-fluid-interfaces-on-intent-and-projection-36d158db7395): the exact projection and spring constants.

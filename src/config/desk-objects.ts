// Behaviour numbers for the 3D objects on the sheet (the ID card, the music player, the mug, the Figma badge).

/**
 * Coming back from a case study there's no opening, so the objects load once the page has
 * settled, one after another. `idle` is the longest each waits for the browser to be idle, in ms,
 * growing by `idleStep` per object. Browsers without requestIdleCallback wait `timer` ms, growing
 * by `timerStep`.
 */
export const OBJECT_LOAD_DELAY = { idle: 1500, idleStep: 500, timer: 300, timerStep: 100 };

/**
 * Objects that stay as their still picture on phones (the phone composition in HOME_LAYOUT). A still
 * mug looks the same as the live one at rest, and on a phone its only movement was a slosh on tap,
 * which didn't justify a WebGL context, its shaders and its reflection map during the opening.
 * It still counts as solid, so prints bump into it and rest on its rim.
 */
export const STILL_ON_PHONE: readonly string[] = ['coffee-mug'];

/**
 * The 3D objects arrive as their still pictures so the page, its opening and the browser's loading
 * bar finish without waiting on three.js or WebGL shader compilation (notes/perf-audit.md). Once
 * the page has loaded and the opening is over, on a fast connection they mount one by one in the
 * background whenever the browser is idle (waiting at most `idleTimeout` ms, or `fallbackDelay` ms
 * where requestIdleCallback isn't available) and the sheet has been still for `panQuiet` ms. On a
 * slow connection, or if someone reaches for an object before its turn, it mounts on a mouse
 * within `reach` CSS px or a press on its picture (`remeasure` throttles the hover box check).
 */
export const OBJECT_INTENT = {
  reach: 48,
  remeasure: 100,
  idleTimeout: 1500,
  fallbackDelay: 200,
  panQuiet: 250,
};

/**
 * A device that reports this many GB of memory or less (navigator.deviceMemory)
 * keeps every object as its still, as does Save-Data. Three WebGL scenes and three.js are a lot for
 * a phone with 2 GB.
 */
export const OBJECT_FRUGAL_MEMORY = 2;

/**
 * The still pictures (src/assets/objects/stills/) were drawn at the browser's default font size,
 * this many sheet px to a rem, at twice that many image pixels.
 */
export const STILL_REM_PX = 16;

/**
 * A device that can't keep up gets fewer pixels, a step at a time, so the motion stays smooth, and
 * gets them back once it has kept up for a while. Frames that take longer than `slowFrame` ms on
 * average while an object moves mean the device can't keep up, and the pixel ratio drops by
 * `ratioStep`, down to `ratioFloor`. A screen that only refreshes 30 times a second (a phone
 * saving battery) isn't slow, so a frame only counts as slow if it also takes `slowFrameRatio`
 * times the quickest frame seen. It's judged over `slowFrameCount` frames at a time. Frames that
 * stay quick for `quickFrameCount` let the ratio climb back a step.
 *
 * Frame gaps outside `frameGapMin` to `frameGapMax` ms say nothing about the device and aren't
 * counted: a longer one is a switched-away tab or a stalled page, and a shorter one is two frames
 * landing almost together. `settleFrames` frames are left out of the count after the pixel ratio
 * changes, while the new buffer is made. Nothing is judged for `startQuiet` ms after an object
 * goes live, while the page is still busy loading, nor while the opening slides its canvas in.
 */
export const DESK_OBJECT_ADAPTIVE = {
  slowFrame: 22,
  slowFrameRatio: 1.5,
  slowFrameCount: 30,
  quickFrameCount: 240,
  ratioStep: 0.5,
  ratioFloor: 1,
  frameGapMin: 3,
  frameGapMax: 100,
  settleFrames: 5,
  startQuiet: 2000,
};

/**
 * How much of the direct light comes from all round and how much from the sun, as shares of π.
 * Together they add up to π on a surface facing up, which in three.js shows a colour exactly as
 * given, so a print matches its Figma export. Every object shares this light, which comes from the
 * one sun, --sun-x and --sun-y in tokens.css.
 */
export const DESK_LIGHT = { ambient: 0.6, sun: 0.46 };

/**
 * The pre-drawn shadows' resolution: `perDeviation` texture pixels per standard deviation of the
 * softest layer's blur, between `min` and `max` pixels per CSS px. A crisp contact shadow gets
 * about one per CSS px and a soft lifted one half that, where they were all drawn at two.
 */
export const SHADOW_RASTER = { perDeviation: 2, min: 0.5, max: 2 };

/**
 * How big each object's studio reflection is drawn, in px per cube face. three.js draws 256 by
 * default. 128 is quicker to make when an object mounts and takes a quarter of the GPU memory.
 * The mug's glaze and the player's plastic are rough enough that their stills came out the same
 * at 128, and the card's laminate showed no change either, only a few pixels on the strap's edges.
 */
export const STUDIO_SIZE = {
  'coffee-mug': 128,
  'music-player': 128,
  'id-card': 128,
  'figma-badge': 128,
};

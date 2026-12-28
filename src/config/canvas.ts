// Canvas behaviour numbers. Lengths such as the edge allowance and the arrow-key steps are rem
// tokens in src/styles/tokens.css; these are the unitless numbers for how the canvas moves.

/** The sheet opens at this scale, 80% of its natural size. With a mouse or trackpad it stays there. */
export const CANVAS_SCALE = 0.8;

/**
 * Where the home page keeps the visitor's spot on the sheet in sessionStorage, so coming back
 * from a case study lands on the print they opened.
 */
export const CANVAS_RESTORE_KEY = 'canvas-position';

/**
 * The phones' "drag with your finger" line goes once the visitor has panned the sheet `distance`
 * CSS px from where it opened. It isn't remembered, so it shows again on every load.
 */
export const DRAG_HINT_DISMISS = { distance: 40 };

/**
 * The pan's physics (src/scripts/canvas/pan-physics.ts). Speeds are in CSS px per ms and times in ms.
 *
 * - The release speed is a least-squares fit over the pointer's last `velocityWindow` ms, and a
 *   pointer that hasn't moved for `stoppedAfter` ms before lifting doesn't glide. Both are Android's
 *   VelocityTracker numbers. The speed is capped at `maxSpeed`.
 * - A glide slows by `decay` every ms, iOS's normal scroll deceleration (0.998), and stops below
 *   `stopSpeed`. A flick of 2 px/ms travels about 1000 px.
 * - Past the sheet's edge a drag stretches like iOS's rubber band, `rubber` (0.55) being Apple's
 *   constant, and springs back with no wobble, settling in about `bounceResponse`.
 * - A flick that would land within `snapRadius` of the screen's shorter side from the name or a
 *   section's middle carries on into it on a spring settling in about `snapResponse`. Only a flick
 *   that would travel `snapMinTravel` of the shorter side snaps, so slow drags stay where they're put.
 * - A mouse wheel's notch glides to its spot over about 3 times `wheelSmoothing` instead of
 *   jumping. A notch is a line or page step, or a vertical step of at least `wheelNotch` px.
 *   Trackpads send smaller steps far more often and stay one to one.
 */
export const PAN_PHYSICS = {
  velocityWindow: 100,
  stoppedAfter: 40,
  maxSpeed: 8,
  decay: 0.998,
  stopSpeed: 0.02,
  rubber: 0.55,
  bounceResponse: 400,
  snapRadius: 0.22,
  snapMinTravel: 0.3,
  snapResponse: 550,
  wheelSmoothing: 60,
  wheelNotch: 50,
};

/**
 * On touch screens, two fingers can pinch the canvas up to this scale and back down to the
 * opening scale. Phones and tablets have no Ctrl + plus, and the canvas blocks the browser's
 * own pinch zoom, so without this their visitors couldn't make the text bigger.
 */
export const CANVAS_TOUCH_MAX_SCALE = 1.5;

/**
 * How many image pixels a print gets for each screen pixel it covers. Every print is turned a
 * little, and turning an image resamples it, so twice the pixels keeps the small text in the
 * boards crisp. Much more than that only adds weight: shrinking a big file down that far
 * softens it again.
 */
export const PRINT_IMAGE_DENSITY = 2;

/**
 * The prints' images are sized for the opening scale, so most phones never download files big
 * enough for a pinch. Once a pinch has held still past `scale` for `delay` ms, the prints on the
 * screen or within `margin` screens of it ask for files sized for CANVAS_TOUCH_MAX_SCALE, all in
 * one step, so each print is fetched again at most once.
 */
export const PRINT_SHARPEN = { scale: 1, delay: 200, margin: 0.5 };

/**
 * The row on each side that starts off screen loads after the 3D objects have loaded, so it doesn't
 * hold them up on a slow connection, or after `cap` ms if they're still loading. Then it waits for
 * the browser to be idle, `idle` ms at most. Browsers without requestIdleCallback wait `timer` ms.
 */
export const PRINT_LATER_DELAY = { cap: 4000, idle: 1000, timer: 200 };

/**
 * How far a finger may move, in CSS px, and still count as a tap. Past this a finger on a card
 * lifts it, and a finger on the paper pans.
 */
export const TOUCH_SLOP = 8;

/** A mouse or pen has to move this many CSS px with the button down before a card is picked up. Less is a click. */
export const CARD_DRAG_THRESHOLD = 4;

/**
 * The springs a card moves on when it's picked up and dropped. With this damping the card
 * overshoots a little and settles, the way a light sheet does when it lands.
 */
export const CARD_SPRING = { stiffness: 420, damping: 24 };

/**
 * On a cold load the sheet waits under a cover of plain paper until the paper tile has decoded
 * and the name, role and intro fonts have arrived, so it never shows half painted (LiftCover.astro).
 *   SHEET_COVER_MAX_WAIT   ms to wait at most, counted from when the page opened. On a slow
 *                          connection the cover lifts anyway, and the texture goes on once the
 *                          tile has decoded.
 */
export const SHEET_COVER_MAX_WAIT = 2000;

/**
 * The opening on a first visit (src/scripts/canvas/present.ts). The name shows on its own
 * while the prints decode and the ID card draws its first frame, then everything is set down.
 *   PRESENT_MAX_WAIT   ms to wait at most. Anything not ready by then lands on its own later.
 *   PRESENT_STAGGER    ms between one print landing and the next, from the name outwards.
 *   PRESENT_TILT       the most degrees a print leans away from its resting angle before it lands.
 */
export const PRESENT_MAX_WAIT = 4000;
export const PRESENT_STAGGER = 45;
export const PRESENT_TILT = 1.5;

/**
 * A print let go mid-flick slides on across the paper, a little less far than a disc, since paper
 * drags on paper.
 *   PRINT_FRICTION      how fast it slows, per second (an exponential decay).
 *   PRINT_MAX_SPEED     the fastest it can go, in rem a second.
 *   PRINT_SLEEP_SPEED   below this, in rem a second, it stops.
 *   PRINT_EDGE_BOUNCE   the share of its speed it keeps when it meets the sheet's edge.
 */
export const PRINT_FRICTION = 8;
export const PRINT_MAX_SPEED = 80;
export const PRINT_SLEEP_SPEED = 0.4;
export const PRINT_EDGE_BOUNCE = 0.4;

/** A print sliding into the coffee mug bounces off with this share of its speed. */
export const PRINT_MUG_BOUNCE = 0.3;

/**
 * A print let go over the mug rests on its rim if the picture's middle is at least this many rem
 * inside the rim. Any less and there isn't enough under it, so it comes off.
 */
export const PRINT_RIM_MARGIN = 0.75;

/**
 * A print let go hanging off the rim tips and slides off outwards, starting at PRINT_TIP_SPEED and
 * gathering PRINT_TIP_ACCEL, in rem a second and rem a second squared, until none of it is over the
 * mug. Then it drops to the paper. Nothing drags on it while it tips, so it lands still moving.
 */
export const PRINT_TIP_SPEED = 4;
export const PRINT_TIP_ACCEL = 70;

/**
 * Which 3D object on the sheet gets a press where they overlap, highest first. It follows the
 * drawing order in DeskObjects.astro: the ID card's canvas comes after the music player's, so it lies on top.
 * The mug comes last because it never takes a press: a tap only sloshes it, and the sheet still pans.
 * The Figma badge lies under the card and over the player.
 */
export const SHEET_PRESS_ORDER = { idCard: 3, figmaBadge: 2, musicPlayer: 1, coffeeMug: 0 };

/** Presses on these keep their own behaviour (a click, a text selection) instead of panning the sheet. */
export const CANVAS_NO_PAN = 'a, button, input, select, textarea, label, summary, [data-select], [data-no-pan]';

/**
 * The ink on the name, role and intro is drawn once into a picture (src/scripts/canvas/ink.ts).
 * It gets at most this many image pixels per CSS px, which is sharp on any phone and keeps the
 * picture's memory small.
 */
export const INK_MAX_PIXEL_RATIO = 3;

/**
 * The ink picture is drawn at this many times the screen's pixels, then shrunk to fit. At one to
 * one the filter's rough edge and grain landed on whole pixels, and the small intro text looked
 * jagged and thin on a laptop.
 */
export const INK_SUPERSAMPLE = 2;

/**
 * The ink is only supersampled on screens with fewer than this many device
 * pixels per CSS px, the 1x laptop screens where it looked jagged. Phones have 2.5 to 3, where one
 * canvas pixel per device pixel already looks smooth, and supersampling there quadrupled the
 * filter's work and doubled the time until the page was ready (notes/perf-audit.md).
 */
export const INK_SUPERSAMPLE_BELOW_DPR = 2;

/** After a pinch, resize or font size change, the ink is drawn again once things hold still this long, in ms. */
export const INK_REDRAW_DELAY = 200;

/** Room left round the text in the ink picture, as a share of the largest text's font size, for glyphs that reach past their line. */
export const INK_BAKE_PAD = 0.5;

/**
 * The opening scale on smaller screens. The sheet opens at CANVAS_SCALE when the screen's short
 * side can show `shortSide` rem of sheet at it, and smaller when it can't, down to `minScale`. So
 * a phone held either way, a short laptop and a zoomed-in browser all keep the name and the
 * text around it in view. It never opens larger than CANVAS_SCALE, which the print images are sized for.
 */
export const OPENING_FIT = { shortSide: 40, minScale: 0.56 };

/**
 * On a touch screen, turning the device between portrait and landscape swaps the composition
 * (HOME_LAYOUT), so the page reloads under this sessionStorage key and opens without the
 * entrance. A mouse device keeps the composition it opened with, so docking dev tools or
 * dragging a window narrow never reloads it.
 */
export const OPENING_RELOAD_KEY = 'canvas-turned';

/**
 * The /test?frames meter (frame-meter.ts). It keeps timing frames for `trail` ms after the sheet's
 * last move, so a glide counts, reports `reportAfter` ms after that, and skips a pan of fewer than
 * `minFrames` frames.
 */
export const FRAME_METER = { trail: 150, reportAfter: 300, minFrames: 10 };

/**
 * The résumé on the desk is drawn from a picture made from its SVG at build time,
 * instead of the SVG itself. Inside the fold's 3D turn Firefox drew the SVG at its size on screen
 * and then resampled it, so it went soft, more so once lifted. This is the picture's height for a
 * 1x screen, twice the page's 20rem at the default font size, so a lift stays sharp. Screens of 2x
 * and up get one twice as tall, enough for a pinch on a 3x phone.
 */
export const RESUME_RASTER_HEIGHT = 640;

/** How long the sheet stays still before a cut caption is checked again, in ms (captions.ts). */
export const CAPTION_CHECK_AFTER = 120;

/**
 * How far, in CSS px, the opening centre has to drift from the middle of the screen before the
 * quiet "Back to centre" control appears on the home canvas.
 */
export const RECENTRE_SHOW_DISTANCE = 160;

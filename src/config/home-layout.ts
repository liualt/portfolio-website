// Where things sit on the home page's canvas: a few fixed compositions, one for each type of
// screen, each placed by hand. canvas-layout.ts still holds the work sections and the print sizes
// /test/desk is tuned at.
//
// A screen gets the composition for its shape (its width over its height). Each composition
// has a frame, the patch of sheet in rem it was drawn for, and the sheet opens at the scale that
// fits that frame on the screen, so the composition looks the same on every screen of its type.
// Screens of one type still differ a little in shape, so things that sit near an edge are measured
// from that edge: a print peeks in by the same amount and the badge stays wholly in view. Things
// near the name are a fixed distance from it.
//
// Every place is in rem from the middle of the screen at the opening, which is also where Home
// takes the visitor back to. The name block sits a little above it (`nameY`), where the eye puts
// the middle of a page.

/**
 * Where the opening's middle starts on the sheet. The page then cuts the sheet to what's on it and
 * moves this to match, so it only holds when the page's scripts don't run.
 */
export const HOME_START = { x: 144, y: 75 };

/**
 * The bare paper past the outermost thing, in rem, on every side and every screen. It's a little
 * over a print's height: enough that the edge of the sheet frames the work rather than crowding it,
 * and little enough that a pan past the last print soon meets the deckle.
 */
export const HOME_MARGIN = 16;

/**
 * The same margin on phones. A phone draws its work 1.4 times larger, so
 * 16rem of bare paper on every side made the sheet about seven screens big, and every pan or pinch
 * had that much more to draw (notes/perf-audit.md). 10rem is still over half a print's height.
 */
export const HOME_MARGIN_PHONE = 10;

/**
 * The prints at 0.85 of PRINT_HEIGHT in canvas-layout.ts. The sheet opens at about 0.9 on a laptop
 * rather than 0.8, so on screen they come out a little under that size.
 */
export const HOME_METRICS = { printHeight: 11.9, gap: 3.4, rowPitch: 20.4, headingToRow: 8.5 };

/**
 * How far the ID card is turned, anticlockwise, in degrees. It's the same on every screen because
 * the card's still picture is drawn turned, and there's one picture.
 */
export const HOME_CARD_ANGLE = 28;

/**
 * How far past the screen's edge the sheet reaches, in rem, when the work is narrower than the
 * screen. Just enough that the deckle never shows as a line along the edge.
 */
export const HOME_OVERREACH = 2;

/**
 * The opening is laid out once for the screen's size, so a real change of size reloads the page laid
 * out afresh, on every device. `settle` is how long the size must hold still first, in ms, so
 * dragging a window edge reloads once at the end. `margin` is how far the shape must pass a
 * composition's minAspect before it switches, so a size near the line doesn't flip back and forth.
 * Within one composition, the page reloads when the width moves by `width` px or the height by
 * `height` px. The height allowance is larger than a phone's sliding toolbar, so that alone never
 * reloads it.
 */
export const HOME_RECOMPOSE = { settle: 250, margin: 0.05, width: 32, height: 160 };

/**
 * The scale is held between these, so a huge monitor doesn't blow the sheet up and a phone stays
 * readable. Text on the sheet has floors on screen, so a phone opening further out only shrinks the
 * objects and the gaps, never the type.
 */
export const HOME_SCALE = { min: 0.475, max: 1 };

/**
 * A place on one axis. A plain number is that far from the middle of the screen. `{ side, inset }`
 * is measured from the screen's edge: `side` -1 is the left or top edge and 1 the right or bottom,
 * and `inset` how far in from it the thing's middle (or for the résumé, its top-left corner) lies.
 * A negative inset is past the edge.
 */
export type Axis = number | { side: -1 | 1; inset: number };

export interface HomeComposition {
  /** Set on the html element as `data-screen`, so CSS can tell the compositions apart. */
  name: 'wide' | 'landscape' | 'upright' | 'phone';
  /** Picked for screens whose width over height is at least this. The list is checked in order. */
  minAspect: number;
  /** The patch of sheet, in rem, the composition was drawn for. The opening scale fits it on the screen. */
  frame: { w: number; h: number };
  /**
   * `'width'` fits only the frame's width, so every screen of this type shows the same picture
   * at its own size, and a short screen shows less at the bottom instead of shrinking everything.
   * Left out, the frame fits both ways.
   */
  fit?: 'width';
  /**
   * How much bigger the work sections are drawn than HOME_METRICS: prints, gaps, headings and the
   * room between rows. Left out, 1. Rows in `product` and `brand` are spaced for it.
   */
  work?: number;
  /** Extra room between neighbouring prints in a row, in rem, on top of the scaled gap. */
  workGap?: number;
  /** The name block's middle, above the screen's middle. */
  nameY: number;
  /** Which intro column it uses: the wide one or the narrow one for portrait screens. */
  column: 'wide' | 'tall';
  idCard: { x: Axis; y: Axis };
  coffeeMug: { x: Axis; y: Axis };
  figmaBadge: { x: Axis; y: Axis };
  /** The résumé's top-left corner and its turn in degrees. */
  resume: { x: Axis; y: Axis; rotate: number };
  /**
   * Each work section: the x of the edge its rows line up on (the side facing the name), and each
   * row's top. Every row lines its nearest print up on that edge.
   */
  product: { edge: Axis; rows: number[] };
  brand: { edge: Axis; rows: number[] };
  /**
   * The pen arrows that point to each section (HomePointers.astro): the middle of
   * each drawing, its width in rem and its turn in degrees. Phones have no room for them and show
   * the drag hint instead, under the slips (`stack.hint`).
   */
  pointers?: { product: Pointer; brand: Pointer };
  /**
   * Phones only. A phone is too short for things placed from the middle: the name block holds a
   * size on screen, so it takes more of the sheet the smaller the phone, and ran into everything
   * around it. With `stack`, the page measures the name block (and the slips under it, where
   * they're shown) and stacks from that instead. The block's top is at least `nameTop` below the
   * screen's top edge, under the card, and lower on taller phones, where `nameY` puts it. The drag
   * hint's top sits `hint` below the slips, in the gap above the résumé and badge. The résumé's top and the badge's middle are never higher than `resumeGap`
   * and `badgeGap` below the text, however short the screen. The work rows move with the name.
   */
  stack?: { nameTop: number; hint: number; resumeGap: number; badgeGap: number };
}

export interface Pointer {
  x: Axis;
  y: number;
  w: number;
  turn: number;
}

// The compositions, widest first.
//
// Each frame is about 68rem tall on landscape screens, so a laptop opens at about 0.9.
//
// Nothing mirrors anything. The mug stands at the upper left, between the corner and the name. The
// ID card hangs at the upper right, its strap looping up off the top. The résumé lies low and far
// left, near the lower UI/UX print, and the Figma badge sits just past the end of the intro. The
// objects are placed from the middle, so the group keeps its shape on every screen of a type. Only
// the prints are placed from the sides, so half of the nearest one always shows. A section's two
// rows sit a row apart, and the UI/UX rows sit a little higher than the Branding ones.
export const HOME_LAYOUT: HomeComposition[] = [
  {
    // Laptops, desktop monitors and ultrawides.
    name: 'wide',
    minAspect: 1.6,
    frame: { w: 112, h: 68 },
    nameY: -2,
    column: 'wide',
    idCard: { x: { side: 1, inset: 18 }, y: { side: -1, inset: 11 } },
    coffeeMug: { x: -31, y: -20 },
    figmaBadge: { x: 25, y: 20 },
    resume: { x: -47, y: 10, rotate: -4 },
    product: { edge: { side: -1, inset: 9.5 }, rows: [-17, 3.4] },
    brand: { edge: { side: 1, inset: 9.5 }, rows: [-11, 9.4] },
    pointers: { product: { x: -32, y: -3, w: 15, turn: 0 }, brand: { x: 33, y: -1, w: 15, turn: 0 } },
  },
  {
    // Tablets on their side and 4:3 or 3:2 laptops.
    name: 'landscape',
    minAspect: 1.15,
    frame: { w: 96, h: 68 },
    nameY: -2,
    column: 'wide',
    idCard: { x: { side: 1, inset: 15 }, y: { side: -1, inset: 11 } },
    coffeeMug: { x: -28, y: -21 },
    figmaBadge: { x: 22, y: 18 },
    resume: { x: -34, y: 11, rotate: -4 },
    product: { edge: { side: -1, inset: 8.5 }, rows: [-18, 2.4] },
    brand: { edge: { side: 1, inset: 8.5 }, rows: [-11, 9.4] },
    pointers: { product: { x: -29, y: -2, w: 13, turn: 0 }, brand: { x: 29.5, y: 2, w: 13, turn: 0 } },
  },
  {
    // Tablets upright, and narrow desktop windows.
    name: 'upright',
    minAspect: 0.7,
    frame: { w: 64, h: 92 },
    nameY: -4,
    column: 'tall',
    idCard: { x: { side: 1, inset: 12 }, y: { side: -1, inset: 13 } },
    coffeeMug: { x: -17, y: -25 },
    figmaBadge: { x: 17, y: 22 },
    resume: { x: -24, y: 14, rotate: -4 },
    product: { edge: { side: -1, inset: 7 }, rows: [-19, 1.4] },
    brand: { edge: { side: 1, inset: 7 }, rows: [-13, 7.4] },
    pointers: { product: { x: -16.5, y: -12, w: 10, turn: 4 }, brand: { x: 18.5, y: 0, w: 10, turn: 0 } },
  },
  {
    // Phones upright. A phone shows about 40rem across, which is only the name and a little either
    // side, so the opening keeps to the name and a pinwheel of things cut by the edges: the mug in
    // the top-left corner with its stain off screen, the card hanging top right, and the résumé
    // rising from the bottom with its header showing. The work sits beside the name as on every
    // other screen, a swipe left or right away. The nearest print of each section shows a sliver
    // at the edge, so there's visibly more paper to either side.
    //
    // The résumé and the badge are the two things to pick up under the slips, so they sit as a pair
    // either side of the middle rather than at the corners. The résumé's x is its left edge and the
    // badge's x is its middle. Their insets count up from the bottom of the part of the screen that
    // shows, which on a phone with its address bar at the bottom ends above the bar
    // (ChooseComposition.astro). The résumé shows about 12 of its 20rem.
    name: 'phone',
    minAspect: 0,
    frame: { w: 42, h: 84 },
    nameY: -2,
    column: 'tall',
    idCard: { x: { side: 1, inset: 11 }, y: { side: -1, inset: 9 } },
    coffeeMug: { x: { side: -1, inset: 2 }, y: { side: -1, inset: 3 } },
    figmaBadge: { x: 7, y: { side: 1, inset: 7 } },
    resume: { x: -15, y: { side: 1, inset: 12 }, rotate: -4 },
    product: { edge: { side: -1, inset: 0.5 }, rows: [-22, -1.6] },
    brand: { edge: { side: 1, inset: 0.5 }, rows: [-13, 7.4] },
    stack: { nameTop: 24, hint: 6.25, resumeGap: 10.75, badgeGap: 15.75 },
  },
];

// The work always sits beside the name: UI/UX to the left, Branding to the right, level with it.
// Compositions have drifted from that more than once, with rows spread above and below the name
// so the work ended up in the corners. This check fails the build if any composition does it
// again. Each section's rows must be one row apart, and the section, from its heading to the end
// of its last caption, must have its middle within `HOME_BESIDE.reach` rem of the name's middle.
// The edges must face the name from either side, too.
const HOME_BESIDE = { reach: 6, captionDepth: 5 };

export function checkBeside(layouts: HomeComposition[]) {
  for (const c of layouts) {
    const where = `home-layout: the composition for minAspect ${c.minAspect}`;
    const k = c.work ?? 1;
    for (const id of ['product', 'brand'] as const) {
      const { rows } = c[id];
      rows.forEach((top, i) => {
        if (i > 0 && Math.abs(top - rows[i - 1] - HOME_METRICS.rowPitch * k) > 0.5) {
          throw new Error(`${where} spreads the ${id} rows ${top - rows[i - 1]}rem apart. They must sit one row (${HOME_METRICS.rowPitch * k}rem) apart, beside the name.`);
        }
      });
      const top = rows[0] - HOME_METRICS.headingToRow * k;
      const bottom = rows[rows.length - 1] + (HOME_METRICS.printHeight + HOME_BESIDE.captionDepth) * k;
      const off = (top + bottom) / 2 - c.nameY;
      if (Math.abs(off) > HOME_BESIDE.reach) {
        throw new Error(`${where} puts the ${id} section ${off.toFixed(1)}rem from the name's level. It must sit beside the name, within ${HOME_BESIDE.reach}rem.`);
      }
    }
    const side = (a: Axis) => (typeof a === 'number' ? Math.sign(a) : a.side);
    if (side(c.product.edge) !== -1 || side(c.brand.edge) !== 1) {
      throw new Error(`${where} must put UI/UX to the left of the name and Branding to the right.`);
    }
  }
}

checkBeside(HOME_LAYOUT);

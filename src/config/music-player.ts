// Behaviour numbers for the music player, its discs and their sound. Sizes and colours are tokens
// in src/styles/tokens.css. Shares are of the player's width, length or thickness, or the disc's
// size, as each comment says, so the whole thing scales with the tokens.

import type { Panel } from '../scripts/objects/desk';

/** The camera's field of view in degrees, narrow like the ID card's, so the sheet looks flat. */
export const PLAYER_FOV = 10;

/** How far in front of and behind the player the camera sees, in sheet px, room for it lifted and leaning. */
export const PLAYER_CAMERA_DEPTH = 400;

/** The player lies a few degrees off straight, like something put down by hand. */
export const PLAYER_ANGLE = -3;

/**
 * The body's cross-section. The top rounds over into the sides like the reference players' extruded
 * aluminium: `crown` is how much of the thickness the rounded part takes, and `power` how square it
 * is (2 is an ellipse, higher is flatter on top with tighter shoulders). The bottom edges get a small
 * radius, as a share of the thickness. The ends are cut square.
 */
export const PLAYER_PROFILE = { crown: 0.72, power: 3.2, bottomRadius: 0.15, samples: 28 };

/**
 * The corner radius of the player's outline seen from above, for its shadow and for discs bouncing
 * off it, as a share of its width. The ends are cut square, so it's only the rounding of the sides.
 */
export const PLAYER_CORNER = 0.03;

/**
 * The black glass over the screen: its width and height as shares of the player's width and length,
 * and the gap above it to the top end as a share of the length. `display` is how far the lit part
 * sits in from the glass's edge, as a share of the player's width.
 */
export const PLAYER_BEZEL = { width: 0.8, height: 0.32, fromTop: 0.07, display: 0.075 };

/**
 * The ring control: its middle's distance from the top as a share of the length, its outer and inner
 * radii and the centre button's radius as shares of the width, how far it stands off the metal as a
 * share of the thickness, and the width of its rounded edge as a share of the width.
 */
export const PLAYER_RING = { y: 0.69, outer: 0.31, inner: 0.145, button: 0.13, raise: 0.035, edge: 0.03 };

/** How far the centre button sinks when pressed, as a share of the thickness. */
export const PLAYER_BUTTON_TRAVEL = 0.05;

/**
 * The slot in the top end: its width and how much of a loaded disc shows above the player, both as
 * shares of the disc's size, so you can see a disc is in. `fromTop` is the slot line's distance in
 * from the top end as a share of the length, and `line` its width as a share of the thickness.
 */
export const PLAYER_SLOT = { width: 1.05, peek: 0.13, fromTop: 0.025, line: 0.07 };

/**
 * How rough each surface is to the light, from 0 (a mirror) to 1 (chalk). The metal is smooth, like
 * the reference players: a brushed grain broke the side highlights into streaks.
 */
export const PLAYER_ROUGHNESS = 0.3;
export const PLAYER_PLASTIC_ROUGHNESS = 0.42;
export const PLAYER_GLASS_ROUGHNESS = 0.07;
/** The slot and the gap round the centre button, dark and a little rough. */
export const PLAYER_DARK_ROUGHNESS = 0.5;


/**
 * The soft boxes the player reflects, in a deep blue room (--player-studio). Metal shows only what
 * it reflects, so these are the player's shading. Like the reference shuffle: a broad box overhead
 * lights the face an even bright blue, matched to the photo by its power, the sides turn a deeper
 * blue, one narrow strip puts a brighter line down the right shoulder and a dim one keeps the left
 * from going black. See `Panel` in desk.ts for what the numbers mean.
 */
export const PLAYER_STUDIO: Panel[] = [
  { angle: 6, bearing: 90, w: 90, h: 110, power: 2.5 },
  { angle: 26, bearing: -40, w: 26, h: 60, power: 1.1, spin: 40 },
  { angle: 46, bearing: 90, w: 14, h: 130, power: 9 },
  { angle: 52, bearing: 270, w: 22, h: 120, power: 0.8 },
  { angle: 100, bearing: 180, w: 140, h: 60, power: 0.12 },
];

/**
 * What everything that isn't metal reflects: the plastic, the glass and the vinyl. A dark room like
 * the ID card's, so a flat surface keeps its true colour, black stays black, and a leaning one
 * catches a soft window up and to the left.
 */
export const PLAYER_DARK_STUDIO: Panel[] = [
  { angle: 22, bearing: -40, w: 30, h: 70, power: 2.4, spin: 40 },
  { angle: 8, bearing: -35, w: 18, h: 24, power: 0.1, spin: 40 },
  { angle: 24, bearing: 120, w: 9, h: 44, power: 1, spin: -30 },
  { angle: 80, bearing: 180, w: 120, h: 50, power: 0.15 },
];

/** The screen's texture resolution, in texels per CSS px of the glass. */
export const SCREEN_TEXELS = 6;

/**
 * The words on the screen: the song name's and the artist's size and the gap between them, all as
 * shares of the player's width, and the brightness of a paused screen, as a share of a playing one.
 */
export const SCREEN_TYPE = { title: 0.1, artist: 0.08, gap: 0.035, pad: 0.06 };
export const SCREEN_PAUSED = 0.45;

/**
 * Where the discs first lie, around the player's middle, in player widths, with y down the page.
 * Three lie fanned out on the right, overlapping, and one has got away up and to the left. The
 * player opens half off the bottom-right corner of the screen, so the stray one leads the eye in
 * towards the name, and the middle of the fan sits just low enough not to show as a sliver.
 */
export const DISC_LAYOUT = [
  { x: 1.12, y: -0.62 },
  { x: 1.38, y: 0.3 },
  { x: 1.08, y: 0.72 },
  { x: -1.6, y: -1.3 },
];

/**
 * The record's face, as shares of its radius: where the grooves start and stop, the coloured
 * centre's radius and the spindle hole's. `grooves` is how many rings are drawn.
 */
export const DISC_FACE = { outer: 0.965, inner: 0.37, centre: 0.33, hole: 0.035, grooves: 46 };

/**
 * The vinyl's roughness in the grooves and on the smooth bands, and the centre's matte print.
 * Neighbouring grooves are `spread` rougher and smoother than `grooves` in turn, so they show as rings.
 */
export const DISC_ROUGHNESS = { grooves: 0.36, spread: 0.14, smooth: 0.1, centre: 0.62 };

/** How bright each groove's pale line is drawn on the black, from 0 to 1. */
export const DISC_GROOVE_LINE = 0.07;

/** How far the vinyl's sheen stretches out from the middle, from 0 (a round spot) to 1. */
export const DISC_ANISOTROPY = 0.75;

/** A thrown disc slows by this rate per second (an exponential decay), like the ID card. */
export const DISC_FRICTION = 6;

/** The fastest a disc can be thrown, in CSS px per second. */
export const DISC_MAX_SPEED = 1600;

/** A disc hitting the sheet's edge, or the player, bounces off with this share of its speed. */
export const DISC_EDGE_BOUNCE = 0.5;
export const DISC_PLAYER_BOUNCE = 0.4;

/** A disc hitting the coffee mug bounces off with this share of its speed. The mug never moves. */
export const DISC_MUG_BOUNCE = 0.4;

/** When a dropped disc meets the paper it bounces back up with this share of its speed. */
export const DISC_BOUNCE = 0.25;

/** The drag speed keeps this share of its last value on each pointer move, so one jittery event doesn't flick the lean. */
export const DISC_DRAG_SMOOTHING = 0.6;

/**
 * A disc let go of this close to the player goes in: its middle within the player's outline grown
 * by this share of the disc's radius.
 */
export const DISC_DROP_MARGIN = 0.25;

/**
 * Putting a disc in: it glides to the slot in the first time, in ms, rising this many player
 * thicknesses on the way so it never cuts through the player, then slides in over the second time.
 * Taking one out slides it out over the third time and sends it off at this speed in CSS px a second.
 */
export const DISC_APPROACH_MS = 420;
export const DISC_ARC = 1.4;
export const DISC_INSERT_MS = 300;
export const DISC_EJECT_MS = 240;
export const DISC_EJECT_SPEED = 700;

/** Everything stops drawing once no disc moves faster than this, in CSS px a second. */
export const DISC_SLEEP_SPEED = 6;

/** Device pixels per CSS px at most, and less on touch screens, which have slower GPUs and denser screens. */
export const PLAYER_MAX_PIXEL_RATIO = 2.5;
export const PLAYER_MAX_PIXEL_RATIO_TOUCH = 2;

/** The most device pixels the drawing buffer may hold. Past it everything is drawn a little softer. */
export const PLAYER_MAX_BUFFER_PIXELS = 4_000_000;

/** Screens this dense or denser skip multisampling, which costs four times the buffer memory. */
export const PLAYER_ANTIALIAS_BELOW = 2;

/**
 * The canvas is a box round the player and the discs, sized up to whole blocks of this many sheet
 * px with this share to spare, so it rarely needs a new buffer while a disc slides about.
 */
export const PLAYER_VIEW_BLOCK = 64;
export const PLAYER_VIEW_SPARE = 0.25;

/** How long in ms the sheet must be still before a pinch remakes the buffer, and before hover works again after a pan. */
export const PLAYER_PAN_QUIET = 150;

/** The level everything plays at. */
export const SOUND_MASTER_GAIN = 0.8;

/** The slot's click: a short tick of filtered noise and a low knock, lengths in seconds. */
export const SOUND_SLOT_CLICK = {
  gain: 0.35,
  tick: { length: 0.03, frequency: 2600, q: 1.2 },
  knock: { from: 180, to: 60, length: 0.06, gain: 0.6 },
};

/** How the test tunes are made. See test-tunes.ts. Gains are shares of full level, times in seconds. */
export const TEST_TUNE = {
  sampleRate: 32000,
  passes: 2,
  tail: 1.5,
  pad: { gain: 0.05, attack: 0.35, cutoff: 1400 },
  bass: { gain: 0.16 },
  arp: { gain: 0.045, cutoff: 2600 },
  kick: { from: 120, to: 45, length: 0.16, gain: 0.3 },
  hat: { cutoff: 7000, gain: 0.035 },
};

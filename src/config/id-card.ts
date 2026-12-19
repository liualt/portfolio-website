// Behaviour numbers for the club ID card and its lanyard. Sizes and colours are tokens in
// src/styles/tokens.css. These are the unitless numbers for how the card and the strap move.

/** Used only when the card front hasn't loaded: a CR80 card is 54 by 85.6 mm. */
export const ID_CARD_ASPECT = 85.6 / 54;

/** Corner radius as a share of the card's width. A CR80 card's corners are 3.18 mm. */
export const ID_CARD_CORNER = 3.18 / 54;

/**
 * The punched slot the clip goes through: its width and height as shares of the card's width,
 * and how far its middle sits below the top edge, also as a share of the width. It sits in the
 * dark band above the photo, the way the real card is punched.
 */
export const ID_CARD_SLOT = { width: 0.3, height: 0.05, fromTop: 0.055 };

/**
 * The camera's field of view in degrees. A narrow lens looks nearly straight down like the rest
 * of the sheet, so a flat card shows its print, and a leaning one catches the light.
 */
export const ID_CARD_FOV = 10;

/** How far in front of and behind the card the camera sees, in sheet px, room for it lifted and leaning. */
export const ID_CARD_CAMERA_DEPTH = 400;

/**
 * The most device pixels drawn per CSS px, however far the sheet is zoomed. Past it only memory
 * grows. Touch screens get less: a phone's GPU is slower and its screen denser, so the card is
 * drawn a little softer there instead of a little slower.
 */
export const ID_CARD_MAX_PIXEL_RATIO = 3;
export const ID_CARD_MAX_PIXEL_RATIO_TOUCH = 2;

/**
 * The most device pixels the card's drawing buffer may hold. A zoomed-in tablet would otherwise
 * ask for a buffer of hundreds of MB; past this the card is drawn a little softer instead.
 */
export const ID_CARD_MAX_BUFFER_PIXELS = 6_000_000;

/**
 * Smoothing the edges with multisampling costs four times the buffer memory. On screens this dense
 * or denser the pixels are small enough that the edges look smooth without it.
 */
export const ID_CARD_ANTIALIAS_BELOW = 2;

/**
 * The canvas is a box round the card and strap. It's sized up to whole blocks of this many sheet
 * px, with this share to spare, so a strap moving about inside it rarely needs a new buffer.
 */
export const ID_CARD_VIEW_BLOCK = 64;
export const ID_CARD_VIEW_SPARE = 0.25;

/**
 * How long in ms the sheet must be still before a pinch remakes the card's buffer at the new size,
 * and before a resting pointer can lean the card again after a pan.
 */
export const ID_CARD_PAN_QUIET = 150;

/**
 * A thrown card slides to a stop like the sheet after a flick: its speed falls by this rate per
 * second (an exponential decay), and its spin by the second rate.
 */
export const ID_CARD_FRICTION = 8;
export const ID_CARD_SPIN_FRICTION = 10;

/** The fastest a card can be thrown, in CSS px per second, so a wild flick doesn't fly it off. */
export const ID_CARD_MAX_SPEED = 1400;

/** The fastest it can spin, in turns per second. */
export const ID_CARD_MAX_SPIN = 0.4;

/** A card hitting the sheet's edge bounces off with this share of its speed. */
export const ID_CARD_EDGE_BOUNCE = 0.45;

/**
 * A card hitting the coffee mug bounces off with this share of its speed, and turns by this share
 * of the spin a real knock at that spot would give it, so a glancing hit on a corner swings it round.
 */
export const ID_CARD_MUG_BOUNCE = 0.35;
export const ID_CARD_MUG_SPIN = 0.6;

/**
 * A card held off-centre turns to trail behind the hand, closing this share of the gap each step
 * (60 a second). Turning all the way at once made it twitch with every small wobble of the pointer.
 */
export const ID_CARD_HELD_TURN = 0.12;

/**
 * A card held closer to its middle than this share of its width doesn't turn at all, since there's
 * no corner for it to swing round from.
 */
export const ID_CARD_HELD_STILL = 0.1;

/**
 * The held card's spin is smoothed over steps, keeping this share of the last step's, so one
 * jerky step doesn't decide the spin it's thrown with.
 */
export const ID_CARD_HELD_SPIN_SMOOTHING = 0.7;

/** A let-go card, or one let go of by its strap, keeps this share of its turn, so it doesn't spin off. */
export const ID_CARD_THROW_SPIN = 0.4;

/** The drag speed keeps this share of its last value on each pointer move, so one jittery event doesn't flick the lean. */
export const ID_CARD_DRAG_SMOOTHING = 0.6;

/** When a dropped card meets the paper it bounces back up with this share of its speed. */
export const ID_CARD_BOUNCE = 0.28;

/** The strap's whole length, both strands together, in card heights. */
export const LANYARD_LENGTH = 4.2;

/**
 * How many points the strap is simulated with. The drawn strap is a smooth curve through them, so
 * a few dozen are enough for its widest loops.
 */
export const LANYARD_POINTS = 28;

/** Passes over the strap's constraints each step. More keeps it from stretching. */
export const LANYARD_ITERATIONS = 8;

/**
 * The physics steps this many times a second, whatever the screen's frame rate, and at most this
 * many times in one frame, so a slow frame doesn't snowball into a slower one. Drawn frames between
 * steps show the card and strap part way from one step to the next.
 */
export const ID_CARD_STEPS_PER_SECOND = 60;
export const ID_CARD_MAX_STEPS_PER_FRAME = 4;

/**
 * Steps run unseen to lay the strap down before it's first drawn, and after a font size change
 * moves the card.
 */
export const LANYARD_SETTLE_STEPS = 120;
export const LANYARD_RESETTLE_STEPS = 40;

/**
 * How much of its speed the strap keeps each step (60 a second). Webbing on paper drags, so it
 * whips briefly behind a thrown card and then lies still.
 */
export const LANYARD_KEEP = 0.8;

/**
 * The paper's grip: when nothing pulls the strap, a point creeping slower than this many CSS px a
 * step stops dead, so the strap comes to rest instead of slowly drifting into shape.
 */
export const LANYARD_GRIP = 0.6;

/**
 * The sharpest the strap can turn at any one point, in degrees. With the strap's segment length
 * this sets its tightest loop, about half a card wide at 30, as in the photos of the real lanyard.
 */
export const LANYARD_MAX_TURN = 30;

/**
 * How far a segment can go slack, as a share of its length. The tape can't stretch, but it doesn't
 * push either: pushing made a strap the card slid into buckle into small curls.
 */
export const LANYARD_SLACK = 0.95;

/**
 * Twisted satin springs back towards lying straight, so loops open out instead of staying wound
 * up. The share of the way each point moves towards the line between its neighbours, each step.
 */
export const LANYARD_SPRING_BACK = 0.04;

/**
 * Flat tape can't curve sideways in its own plane: it turns by tipping up onto its edge. Where the
 * strap curves as tightly as this radius, in strap widths, or tighter, it stands up to the most
 * tilt, in degrees. Straight runs lie flat.
 */
export const LANYARD_EDGE_RADIUS = 2.5;
export const LANYARD_EDGE_TILT = 70;

/**
 * How quickly the tilt follows the curve along the strap: the share of the gap closed at each drawn
 * sample. Lower turns the tape over more gradually.
 */
export const LANYARD_EDGE_EASE = 0.25;

/**
 * The two strands push apart where they come within this many strap widths of each other, so a
 * pulled lanyard opens into a loop instead of folding into one doubled strap. 0 turns it off. The
 * second number is how hard, as a share of the overlap closed each pass.
 */
export const LANYARD_SPREAD = 1.2;
export const LANYARD_SPREAD_STRENGTH = 0.3;

/** Everything goes still once nothing has moved more than this many CSS px a step for this many ms. */
export const ID_CARD_SLEEP_SPEED = 0.12;
export const ID_CARD_SLEEP_AFTER = 350;

/** However it's moving, everything is stopped this many ms after it was let go. */
export const ID_CARD_SLEEP_LIMIT = 2000;

/**
 * How rough the surfaces are to the light, from 0 (a mirror) to 1 (chalk). The laminate is glossy
 * and the satin strap a little less, so both catch the same soft boxes, the way they do in the
 * photos of the real card.
 */
export const ID_CARD_ROUGHNESS = 0.3;
export const ID_CARD_EDGE_ROUGHNESS = 0.35;
export const LANYARD_ROUGHNESS = 0.42;

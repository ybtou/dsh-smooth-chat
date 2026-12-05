import { SHIMMER_SELECTOR, STREAMING_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { motionMs } from '../../../shared/motion'

/** Content is streaming: the host writes both marks, and only then is there a follow to lose. */
export const FOLLOW_RUNNING_SELECTOR = STREAMING_SELECTOR + ', ' + SHIMMER_SELECTOR

/**
 * The curve the slide travels on: its own reading of the distance left has to
 * be the same curve. A curve that starts gently and lands gently, so a burst
 * does not begin with a step: the token set carries both, and this is the one
 * knob the reading of the motion hangs on.
 */
export const GLIDE_EASE_TOKEN = '--dsh-claude-ease-roll'
/** The longest a slide may run: the token the motion is defined against. */
export const GLIDE_LONGEST_MS = motionMs('--dsh-claude-duration-slide')
/** How much of a new arrival gap the smoothing takes: a faster arrival bounds the slide at once. */
export const GLIDE_GAP_SHARE = 0.4
/** The shortest slide: less than a few frames reads as the write itself. */
export const GLIDE_MIN_MS = 90
/** The longest: a slide still running when the next piece lands carries its distance into the next. */
export const GLIDE_MAX_MS = 320
/** The fastest the column travels, in pixels a millisecond: past this one frame jumps the eye. */
export const GLIDE_PACE_CEILING_PX_PER_MS = 0.5
/**
 * The most the column is ever drawn below its place.
 *
 * The carried distance is the blank band: the slide draws the column lower than
 * the place the host's write left it by exactly what it still owes, and the
 * stretch that opens above the column's first row is that many pixels of
 * nothing — the reader's own message pushed down the screen behind a gap. A
 * piece of an answer is a few pixels, a table row about thirty, and one piece's
 * worth of debt is all the smoothing can hide; anything longer is a visible
 * gap, so it lands with the host's own write instead.
 */
export const GLIDE_MAX_CARRY_PX = 32
/**
 * The widest position write a slide answers. A wider write belongs to a mount
 * or an expansion, not to a piece of the answer: opening a session lays a whole
 * transcript out at once, an expanded body lands its height in one step, a
 * restored position lands in one step. Such a write stands, and the slide it
 * interrupts is dropped with it.
 */
export const GLIDE_MAX_WRITE_PX = 320
/**
 * How long a write still counts as the answer's own after its streaming mark
 * goes. The host settles a finished table two seconds past the last burst with
 * one shrink; a slide that stood down at the mark dropped that write to a jump.
 */
export const GLIDE_SETTLE_MS = 2500

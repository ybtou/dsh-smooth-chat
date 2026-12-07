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
/** The most the column is ever drawn below its place; the rest of a wider burst lands with the host's own write. */
export const GLIDE_MAX_CARRY_PX = 320
/**
 * The widest position write a slide answers. A wider write belongs to a mount,
 * not to the answer: opening a session lays a whole transcript out at once and
 * writes the end in one step, a panel opening rewraps it, a restored position
 * lands in one step. Sliding such a write drags the column hundreds of pixels
 * for a growth that never happened, and the clamp then turns a three-thousand
 * pixel restore into a 320px lurch that has to be paid back on screen.
 */
export const GLIDE_MAX_WRITE_PX = GLIDE_MAX_CARRY_PX
/**
 * The most a wide arrival may carry, and how long it runs. An answer's first
 * screens fill in bursts the host lays down whole: the write that follows one
 * of them is hundreds of pixels, wider than any ordinary slide answers, and
 * standing it is the step the reader sees as the page jumping down the answer.
 * A table laid out in one piece is the same shape.
 */
export const GLIDE_WIDE_CARRY_PX = 1200
export const GLIDE_WIDE_SLIDE_MS = 560
/**
 * How long a write still counts as the answer's own after its streaming mark
 * goes. The host settles a finished table two seconds past the last burst with
 * one shrink; a slide that stood down at the mark dropped that write to a jump.
 */
export const GLIDE_SETTLE_MS = 2500
/**
 * The most a settle slide carries. The general ceiling keeps a mount's
 * thousands of pixels from being dragged on screen; a finished answer's own
 * collapse is hundreds, and it belongs to the reading the slide was made for.
 */
export const GLIDE_SETTLE_CARRY_PX = 640
/** How long a settle slide runs: enough for a collapse of hundreds of pixels to read as motion rather than a step. */
export const GLIDE_SETTLE_SLIDE_MS = 600

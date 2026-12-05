import { SHIMMER_SELECTOR, STREAMING_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { motionMs } from '../../../shared/motion'

/** Content is streaming: the host writes both marks, and only then is there a follow to lose. */
export const FOLLOW_RUNNING_SELECTOR = STREAMING_SELECTOR + ', ' + SHIMMER_SELECTOR

/**
 * The slide's easing is linear, and `animation.ts` says so in its own timing:
 * a bounded speed is the only property that keeps a single frame from jumping.
 * A curve starts at a multiple of its average speed — `cubic-bezier(0.22, 0.61,
 * 0.36, 1)` at 2.77 times — so a table row landing 172px covers 60% of it in the
 * first 70ms, 33px in one frame, which is what a reader sees as the column
 * lurching. Sampled frame by frame on a desktop instance, that row measured
 * 32.9px in a frame before the slide was made linear and 6.7px after.
 */
/** The slide's token duration: the time a nominal distance takes. */
export const GLIDE_LONGEST_MS = motionMs('--dsh-claude-duration-slide')
/**
 * The distance that takes `GLIDE_LONGEST_MS`. With it the slide has a fixed
 * speed, and every other distance gets the time that speed needs: text arrives
 * a few pixels at a time and a table row lands a hundred at once, so both move
 * at the same pace and only the duration differs.
 */
export const GLIDE_NOMINAL_PX = 96
/** The shortest slide: less than a few frames reads as the write itself. */
export const GLIDE_MIN_MS = 96
/** The longest: a slide still running when the next piece lands carries its distance into the next. */
export const GLIDE_MAX_MS = 520
/**
 * The most the column is ever drawn below its place.
 *
 * The carried distance is the blank band: the slide draws the column lower than
 * the place the host's write left it by exactly what it still owes, and the
 * stretch that opens above the column's first row is that many pixels of
 * nothing. A table row is about 170px, so a cap of a few dozen pixels put the
 * rest of every row on the host's own write — the column jumping up by that
 * much in one frame. This cap covers a row; what exceeds it lands with the
 * host's write.
 */
export const GLIDE_MAX_CARRY_PX = 320
/**
 * The widest position write an ordinary slide answers. A wider write belongs to
 * a mount or an expansion, not to a piece of the answer: opening a session lays
 * a whole transcript out at once, an expanded body lands its height in one step,
 * a restored position lands in one step.
 */
export const GLIDE_MAX_WRITE_PX = GLIDE_MAX_CARRY_PX
/**
 * The wide write that is still the answer's own, and the longer stretch it is
 * slid on.
 *
 * An answer filling its first screens is laid down in bursts the host mounts
 * whole, and the write after each is hundreds of pixels; a table laid out at
 * once is the same shape. That is the answer growing, not a mount, so it is slid
 * rather than stood — on a stretch long enough to hold it, at the same speed.
 * Every other wide write is a mount and stands.
 */
export const GLIDE_WIDE_CARRY_PX = 1200
/** The time a write at the wide stretch takes: the same speed as an ordinary slide. */
export const GLIDE_WIDE_SLIDE_MS = 560
/**
 * The host settling the answer after its mark went: the block that collapses as
 * the stream ends lands hundreds of pixels at once, and standing it would show
 * that collapse as a step. Slid on its own stretch, within GLIDE_SETTLE_MS.
 */
export const GLIDE_SETTLE_CARRY_PX = 640
/** The time that settle takes. */
export const GLIDE_SETTLE_SLIDE_MS = 600
/**
 * How long a write still counts as the answer's own after its streaming mark
 * goes. The host settles a finished table two seconds past the last burst with
 * one shrink; a slide that stood down at the mark dropped that write to a jump.
 */
export const GLIDE_SETTLE_MS = 2500

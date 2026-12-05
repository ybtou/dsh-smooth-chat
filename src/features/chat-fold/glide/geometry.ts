/** How a roll is measured: the stretch a reader can see, at the speed an eye follows. */

import { inPagePixels } from '../../../shared/page-zoom'

/** Speed the visible stretch travels at: the duration follows the distance covered, not a fixed figure.
 *  Slower than the eye needs on purpose: a roll draws one frame per display refresh, so a
 *  longer duration buys more frames, and more frames is what makes a fold read as a move
 *  rather than a stack of steps. A busy page paints at half the refresh rate, so the figure
 *  is set for the slow case: the same stretch then still lands on ten frames there. */
const FOLD_ROLL_PX_PER_MS = 0.63
/** Shortest roll: below this a small fold reads as a snap. Held at the length a short roll needs
 *  to survive one stalled frame, so no opening direction falls back to a snack. */
const FOLD_ROLL_MIN_MS = 287
/** Longest roll: past this the press feels stuck. A cap that cuts a long stretch short
 *  makes that stretch travel faster than a short one, and a roll whose speed climbs with
 *  distance steps instead of sliding: at the hundred frames a second a browser gives, an
 *  eleven-hundred pixel body covered in 487ms moves twenty-two pixels a frame. The cap sits
 *  where the extra length still reads as one movement. */
const FOLD_ROLL_MAX_MS = 700

/**
 * Measure visible travel through every clipping ancestor so tall content does not animate at full-height speed.
 *
 * An opening body is the exception: the ancestors it is clipped by are the boxes
 * the roll is about to grow (a disclosure row's family is still one header high,
 * so it clips the whole body away), and reading them would hand the roll a
 * visible reach of a few pixels — the first tenth of the movement would then take
 * nine tenths of the duration, and the rest would snap. The viewport is the only
 * boundary that is true before the host has laid the body out.
 */
export function foldVisibleReach(element: Element, clipAncestors = true) {
  const rect = element.getBoundingClientRect()
  let bottom = Math.min(rect.bottom, window.innerHeight)
  // Every clipping ancestor can narrow the visible range further, so the
  // whole chain is walked; an ancestor whose overflow is visible clips
  // nothing and is skipped. getComputedStyle is not wasted here — the element
  // has just been inserted, and its styles have to be resolved anyway.
  for (let ancestor = clipAncestors ? element.parentElement : null; ancestor !== null; ancestor = ancestor.parentElement) {
    const style = window.getComputedStyle(ancestor)
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
    bottom = Math.min(bottom, ancestor.getBoundingClientRect().bottom)
  }
  return inPagePixels(Math.max(0, Math.min(rect.height, bottom - rect.top)))
}

/** How long the visible stretch of this roll takes: a distance, at the speed an eye follows. */
export function foldRollDuration(visible: number) {
  const span = visible / FOLD_ROLL_PX_PER_MS
  return Math.round(Math.max(FOLD_ROLL_MIN_MS, Math.min(FOLD_ROLL_MAX_MS, span)))
}

/**
 * Whether the host owns this element's height: a body it ceilings (a capped
 * process body, a message fold) is laid out to that ceiling, and rolling it to
 * its content height would end at a height the host changes straight after —
 * the stretch between the two readings is the blank the reader sees, and the
 * correction that follows is the jump.
 *
 * The test is the height the element is laid out at, not the content it holds:
 * a body that already sits at its ceiling (a disclosure row with a scrollable
 * 141px box inside a 798px body of text) ends a roll to that height exactly
 * where the host keeps it, while the frame the host has not yet applied its
 * ceiling to is the one a roll must leave alone.
 */
export function foldHeightCapped(target: HTMLElement) {
  const ceiling = Number.parseFloat(window.getComputedStyle(target).maxHeight)
  if (!Number.isFinite(ceiling)) return false
  return target.getBoundingClientRect().height > ceiling + 0.5
}
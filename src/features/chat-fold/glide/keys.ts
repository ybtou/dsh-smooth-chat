/** One roll's keyframes: the stretch, its segments, and the padding a height cannot take away. */

import { motionEase } from '../../../shared/motion'

/** Share of the duration the offscreen stretch is squeezed into: nobody watches it move. */
const FOLD_OFFSCREEN_SHARE = 0.1

/** The target's own vertical padding: a border-box height cannot take it away, so the roll animates it too. */
function foldOwnPadding(target: HTMLElement) {
  const style = window.getComputedStyle(target)
  const top = Number.parseFloat(style.paddingTop)
  const bottom = Number.parseFloat(style.paddingBottom)
  return { top: Number.isFinite(top) ? top : 0, bottom: Number.isFinite(bottom) ? bottom : 0 }
}

const round2 = (value: number) => Math.round(value * 100) / 100

/* The stretch that sits outside the viewport is squeezed into the first (closing) or last
   (opening) tenth, so the visible stretch gets the whole curve for itself. Each segment
   carries its own easing and the animation stays linear: two curves over one movement read
   as a stall near the end. A collapse to zero height also gives up the target's own padding —
   otherwise four pixels of it survive the animation and leave only when React unmounts, which
   looks like the fold stopping short, waiting, and moving once more. */
export function foldRollKeys(target: HTMLElement, from: number, to: number, visible: number): Keyframe[] {
  // The first frame that paints is not the frame the roll was created in: the host's layout
  // after the press costs one frame or three, and the timeline runs through them. A curve
  // that puts half the distance into its first fifth paints the stretch already half open
  // and reads as no opening at all, so every distance takes the curve that starts gently.
  const glide = motionEase('--dsh-claude-ease-roll')
  // The same holds for the padding: a body that opens from nothing keeps its whole padding
  // on the first frame otherwise, and the opening starts from that height instead of from
  // nothing. Both directions animate it, each from the end it starts at.
  const padding = to <= 0.5 || from <= 0.5 ? foldOwnPadding(target) : null
  const span = to - from
  // Where the visible stretch begins: the height at which the part still on
  // screen starts to give way. Content below the fold disappears first, and the
  // visible reach is measured from the element's own top.
  const travel = to > from
    ? Math.min(to, Math.max(from, visible))
    : Math.max(to, Math.min(from, visible))
  const keys: Keyframe[] = []
  const push = (height: number, offset: number | null, easing?: string) => {
    const frame: Keyframe = { height: `${round2(height)}px` }
    if (padding !== null && span !== 0) {
      const progress = (height - from) / span
      const share = to <= 0.5 ? 1 - progress : progress
      frame.paddingTop = `${round2(padding.top * share)}px`
      frame.paddingBottom = `${round2(padding.bottom * share)}px`
    }
    if (offset !== null) frame.offset = offset
    if (easing !== undefined) frame.easing = easing
    keys.push(frame)
  }
  if (Math.abs(travel - from) < 0.5 || Math.abs(travel - to) < 0.5) {
    push(from, 0, glide)
    push(to, 1)
    return keys
  }
  if (to < from) {
    push(from, 0, 'linear')
    push(travel, FOLD_OFFSCREEN_SHARE, glide)
  } else {
    push(from, 0, glide)
    push(travel, 1 - FOLD_OFFSCREEN_SHARE, 'linear')
  }
  push(to, 1)
  return keys
}
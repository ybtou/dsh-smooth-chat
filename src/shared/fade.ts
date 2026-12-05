import { CHAT_REVEAL_ALPHA_CURVE, CHAT_REVEAL_MIN_OPACITY, CHAT_REVEAL_STEPS } from '../constants'

/**
 * The one fade this package draws: the streaming answer's characters step
 * through it, and every block that arrives beside them steps through the same
 * table, so a row and the text around it come in at the same pace.
 */

/** The opacity one step carries, as a share of full strength; the last step is the element's own colour. */
export function fadeOpacityAt(step: number): number {
  const reached = step / (CHAT_REVEAL_STEPS - 1)
  return CHAT_REVEAL_MIN_OPACITY + (1 - CHAT_REVEAL_MIN_OPACITY) * (1 - (1 - reached) ** CHAT_REVEAL_ALPHA_CURVE)
}

/**
 * Keyframes that hold each step for its own share of the duration and jump
 * between them: the fade is stepped, not a ramp, and a block using it looks
 * like the characters that arrived the same way.
 */
export function fadeInKeyframes(): Keyframe[] {
  const frames: Keyframe[] = []
  for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) {
    const opacity = String(fadeOpacityAt(step))
    frames.push({ opacity, offset: step / CHAT_REVEAL_STEPS })
    frames.push({ opacity, offset: (step + 1) / CHAT_REVEAL_STEPS })
  }
  return frames
}
/** Taking the element's own layout out of the host's hands for the length of a roll. */

import { CHAT_ROLLING_ATTR } from '../../../constants'

/** Return prior inline styles and mark with the clip setup so either direction restores all of them. */
export function foldBeginHeightClip(target: HTMLElement) {
  const previousOverflow = target.style.overflow
  const previousBoxSizing = target.style.boxSizing
  target.style.overflow = 'hidden'
  target.style.boxSizing = 'border-box'
  target.setAttribute(CHAT_ROLLING_ATTR, '')
  return () => {
    target.style.overflow = previousOverflow
    target.style.boxSizing = previousBoxSizing
    target.removeAttribute(CHAT_ROLLING_ATTR)
  }
}
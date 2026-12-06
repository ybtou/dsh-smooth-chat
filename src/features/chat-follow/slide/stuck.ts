import { DISCLOSURE_HEADER_SELECTOR, DISCLOSURE_ROW_SELECTOR, PROCESS_BODY_SELECTOR, PROCESS_EXPANDED_MODE_ATTRIBUTE } from '@dsh-smooth-chat/contracts/dom'

/**
 * Whether a header is the sticky one, remembered per element.
 *
 * `position` is set by the stylesheet and does not change as content grows, but
 * `getComputedStyle` is asked on every write, right after the host's own write
 * has invalidated style — the one moment the answer cannot come from a cache the
 * browser already has. Remembering it removes a style resolution from every
 * streaming batch. An element the host replaces is a new object and misses the
 * cache; one it restyles in place would be remembered wrongly, which the sticky
 * rules do not do.
 */
const stickyHeaders = new WeakMap<HTMLElement, boolean>()

const isSticky = (header: HTMLElement): boolean => {
  const held = stickyHeaders.get(header)
  if (held !== undefined) return held
  const sticky = getComputedStyle(header).position === 'sticky'
  stickyHeaders.set(header, sticky)
  return sticky
}

/**
 * Thinking headers currently stuck against the outer scroller's top edge (D95).
 *
 * @param thinks - the rows that stand open; a folded row has no header on the
 *     page to hold still, and asking it would cost a style read to learn that.
 */
export function stuckThinkHeaders(flow: HTMLElement, scroller: Element | null, thinks: readonly HTMLElement[]): HTMLElement[] {
  if (scroller === null) return []
  const found: HTMLElement[] = []
  let scrollerTop: number | null = null
  for (let i = thinks.length - 1; i >= 0; i -= 1) {
    const think = thinks[i]
    if (!flow.contains(think)) continue
    // Inside a capped process body, the whole body glides as one box with the column.
    const processBody = think.closest(PROCESS_BODY_SELECTOR)
    if (processBody !== null && processBody.closest(`[${PROCESS_EXPANDED_MODE_ATTRIBUTE}]`) === null) continue
    const header = think.querySelector<HTMLElement>(DISCLOSURE_HEADER_SELECTOR)
      ?? think.querySelector<HTMLElement>(DISCLOSURE_ROW_SELECTOR)
    if (header === null || !isSticky(header)) continue
    if (scrollerTop === null) scrollerTop = scroller.getBoundingClientRect().top
    const rowRect = think.getBoundingClientRect()
    const headerRect = header.getBoundingClientRect()
    if (rowRect.top < scrollerTop - 0.5
      && rowRect.bottom > scrollerTop + headerRect.height + 0.5
      && Math.abs(headerRect.top - scrollerTop) <= 2) {
      found.push(header)
    }
  }
  return found
}

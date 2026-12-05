import { DISCLOSURE_HEADER_SELECTOR, DISCLOSURE_ROW_SELECTOR, PROCESS_BODY_SELECTOR, PROCESS_EXPANDED_MODE_ATTRIBUTE } from '@dsh-smooth-chat/contracts/dom'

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
    if (header === null || getComputedStyle(header).position !== 'sticky') continue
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
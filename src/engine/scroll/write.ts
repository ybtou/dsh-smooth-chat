import { skin } from '../skin'
import { SCROLL_EASE_LEAD_PX, easeScroll, isScrollEasing, scrollEnd, stopScrollEase } from '../scroll-ease'
import { FOLLOWING_SOURCES, SCROLL_SOURCE_RANK, type ScrollSource } from './source'

export interface ScrollWriterDeps {
  /** Whether the reader holds a container: a following source writes none of them. */
  readerHolds(container: Element): boolean
  /** Claims the conversation the write belongs to before anything else is read. */
  claimConversation(): void
}

/**
 * The one writer of chat-area scroll positions (D40): every feature asks here, and this
 * decides on the spring of scroll-ease.ts. A request below the ease already running is
 * refused, and composer, follow and process are refused while the reader holds the
 * container. While content streams nothing here writes: the host's follow pins the end,
 * and the follow feature slides what the pin pushed up (D95).
 */
export function createScrollWriter(deps: ScrollWriterDeps) {
  /**
   * The source of the ease running on each container, stale once the spring has let go.
   * A WeakMap because a spring that arrives on its own never asks again, and a Map would
   * hold the container and its conversation subtree for the life of the page.
   */
  const easeSources = new WeakMap<Element, ScrollSource>()

  /** The ease running on a container now, and the source it serves. */
  function runningSource(container: Element) {
    if (!isScrollEasing(container)) {
      easeSources.delete(container)
      return undefined
    }
    return easeSources.get(container)
  }

  /** Whether `source` may move `container` now. */
  function claim(container: Element, source: ScrollSource) {
    deps.claimConversation()
    const running = runningSource(container)
    if (running !== undefined && SCROLL_SOURCE_RANK[source] < SCROLL_SOURCE_RANK[running]) return false
    if (FOLLOWING_SOURCES.has(source) && deps.readerHolds(container)) return false
    return true
  }

  /**
   * Put a container's position down now.
   * @returns whether the write was carried out.
   */
  function writeScroll(container: Element, value: number, source: ScrollSource) {
    if (!claim(container, source)) return false
    const running = runningSource(container)
    if (running !== undefined && SCROLL_SOURCE_RANK[running] < SCROLL_SOURCE_RANK[source]) stopScrollEase(container)
    container.scrollTop = value
    return true
  }

  /**
   * Walk a container's position toward a destination on the spring, replacing the ease
   * running there.
   * @param destination - asked every frame: the position wanted now.
   * @param wanted - asked every frame; false ends the ease where it is.
   * @param lead - the longest stretch glided (scroll-ease.ts).
   * @returns whether the request was carried out.
   */
  function easeScrollFor(container: Element, source: ScrollSource, destination: (element: Element, end: number) => number, wanted: () => boolean, lead = SCROLL_EASE_LEAD_PX) {
    if (!claim(container, source)) return false
    if (skin().motionReduced()) {
      stopScrollEase(container)
      container.scrollTop = destination(container, scrollEnd(container))
      return true
    }
    const following = FOLLOWING_SOURCES.has(source)
    easeScroll(container, destination, () => wanted() && !(following && deps.readerHolds(container)), lead)
    easeSources.set(container, source)
    return true
  }

  /** Walk a container's position to its end, wherever the end goes. */
  function easeScrollToEndFor(container: Element, source: ScrollSource, wanted: () => boolean) {
    return easeScrollFor(container, source, (_element, end) => end, wanted)
  }

  /** End the ease running on a container, when it serves `source` (or whichever source, without one). */
  function stopScrollFor(container: Element, source?: ScrollSource) {
    const running = runningSource(container)
    if (running === undefined) return
    if (source !== undefined && running !== source) return
    stopScrollEase(container)
    easeSources.delete(container)
  }

  return { writeScroll, easeScrollFor, easeScrollToEndFor, stopScrollFor }
}
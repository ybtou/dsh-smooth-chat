import { PROCESS_BODY_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { conversationScroller, isScrollbarStrip } from '../chat-dom'
import type { ReaderHolds } from './holds'
import { MOVING_INTENT_TYPES, TOUCH_END_TYPES, answersFollowTail, contactY, intentReaches, intentTowardEnd, isReaderScrollIntent, isTouchEvent } from './intent-shape'

/**
 * The reader's own gestures over a scroll container, recorded rather than acted on: an intent takes a hold, its direction aims that hold, and a scroll landing back at the end settles it.
 * The browser keeps doing the scrolling; this module only writes what the reader chose, so the following sources can stand down (D40).
 */
export interface ScrollGestures {
  /** A wheel, touch, scroll key, scrollbar press or fragment match over the page. */
  noteIntent(event: Event): void
  /** A scroll on a held container. */
  noteScroll(event: Event): void
}

export interface ScrollGestureDeps {
  holds: ReaderHolds
  /** Note which conversation the gesture lands in before a hold is taken there (core session switch). */
  claim(): void
}

/**
 * Build the two records the owner listens with.
 * @param deps - the hold record they write to and the conversation claim they open with.
 */
export function createScrollGestures(deps: ScrollGestureDeps): ScrollGestures {
  const { holds } = deps
  /** The vertical reading the current touch drag last reported: touchstart's reading is its origin, and each touchmove's travel aims the hold. */
  let touchContactY: number | null = null

  function noteIntent(event: Event) {
    const target = event.target
    // A press or tap on the host's back-to-end button is the reader's own move
    // toward the end, and it ends the hold here rather than at the arrival: the
    // host's jump is the write that brings the position to the end, and growth
    // landing between the press and that jump reads to noteScroll as the host
    // pinning the end, which keeps a hold alive and lets the follow feature put the
    // held position back on the next growth (holdGrowth, features/chat-follow). A
    // tap's touchstart would otherwise take a hold of its own.
    if (answersFollowTail(event, target)) {
      const scroller = conversationScroller()
      if (scroller !== null) holds.releaseReader(scroller)
      return
    }
    if (!isReaderScrollIntent(event)) return
    const moving = MOVING_INTENT_TYPES.has(event.type)
    if (moving) holds.noteMove()
    // The finger left the screen: the drag it ends is aimed already, so this
    // settles holds and takes no new one. Read before the branches below, which
    // would otherwise hold a reader who is leaving.
    if (TOUCH_END_TYPES.has(event.type)) {
      touchContactY = null
      for (const container of holds.containers()) holds.releaseAtTail(container)
      return
    }
    // Direction follows the gesture itself: wheel delta, scroll key polarity, or
    // actual scroll travel under a scrollbar drag. Upward keys, beforematch and
    // scrollbar presses start aimed away so the first scroll step never drops the hold.
    let towardEnd = intentTowardEnd(event)

    let touchAim: boolean | null = null
    if (isTouchEvent(event)) {
      const y = contactY(event)
      if (event.type === 'touchstart') {
        touchContactY = y
        towardEnd = false
      } else if (y !== null) {
        if (touchContactY !== null && y !== touchContactY) touchAim = y < touchContactY
        touchContactY = y
      }
    }
    const isScrollPointer = (container: Element) =>
      event.type !== 'pointerdown'
      || (event instanceof PointerEvent && (isScrollbarStrip(container, event, target) || event.button === 1))

    if (event.type !== 'touchmove') {
      const scroller = conversationScroller()
      deps.claim()
      if (scroller !== null && intentReaches(scroller, event) && isScrollPointer(scroller) && scroller.scrollHeight - scroller.clientHeight > 0) {
        if (event.type === 'pointerdown') holds.beginDrag(scroller)
        if (moving) holds.towardEnd(scroller, towardEnd)
        holds.hold(scroller)
      }
    } else if (touchAim !== null) {
      const scroller = conversationScroller()
      deps.claim()
      if (scroller !== null && holds.held(scroller)) holds.aimDrag(scroller, touchAim)
    }
    if (event.type === 'beforematch') return
    if (!(target instanceof Element)) return
    const body = target.closest(PROCESS_BODY_SELECTOR)
    if (body === null) return
    if (!isScrollPointer(body)) return
    if (event.type === 'keydown' && event.defaultPrevented) return
    if (event.type === 'pointerdown') holds.beginDrag(body)
    if (moving) {
      holds.towardEnd(body, towardEnd)
    } else if (touchAim !== null && holds.held(body)) {
      holds.aimDrag(body, touchAim)
    }
    holds.hold(body)
  }

  /** Release a held container as it comes back to its end, before growth can move the end away again, and hand a released conversation back to the host's follow. */
  function noteScroll(event: Event) {
    const target = event.target
    if (!(target instanceof Element) || !holds.held(target)) return
    const floor = holds.floorOf(target)
    const prevTop = holds.positionOf(target)
    if (holds.dragged(target) && prevTop !== null) holds.aimDrag(target, target.scrollTop > prevTop + 0.5)
    const threshold = holds.releaseThreshold(target)
    const hostGrowthPin = holds.hostGrowthPin(target, floor, threshold)
    holds.rememberPosition(target, target.scrollTop, floor)
    if (!hostGrowthPin) holds.releaseAtTail(target)
  }

  return { noteIntent, noteScroll }
}

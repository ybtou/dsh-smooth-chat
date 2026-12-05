import { CONVERSATION_SCROLL_SELECTOR, FOLLOW_THRESHOLD_PX, PROCESS_BODY_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { skin } from '../skin'

/** How close to a process body's end the reader has to come for his hold on it to end. */
const PROCESS_RELEASE_THRESHOLD_PX = 4

/**
 * The reader's holds: each container he made an intent in and has not come back to the end of, the position he chose there, and the mark the page reads (the waiting line's pin, chat-wait.css).
 * The hold is one record: every change goes through this module, so the position, its revision, its floor and the mark cannot disagree. A position at the end never ends a hold by itself, because the host's follow keeps writing it there; only the reader's own move toward the end does (towardEnd).
 */
export interface ReaderHolds {
  /** The containers held right now, for a loop that changes the set. */
  containers(): Element[]
  /** Whether the container is held, without reading a layout for it. */
  held(container: Element): boolean
  /** Take the hold up at the position the container shows now. */
  hold(container: Element): void
  /** Put the hold down and take its mark off. */
  release(container: Element): void
  /** Take the hold without an intent event: a jump to a turn the reader picked is him choosing where to read. */
  holdReader(container: Element): void
  /** End a hold on a container that no longer shows its own position (a folded body). */
  releaseReader(container: Element): void
  /**
   * Whether the reader still holds this container: an intent was seen there and he has not come back within its end's threshold since.
   * A hold with no move toward the end is answered without reading the position: every following source asks on every frame it runs, and a reading taken after the host's writes is a layout pass over the whole page (D9).
   */
  stillHeld(container: Element): boolean
  /** Settle a hold the reader's drag carried back to the end, and hand the conversation's follow back with it. */
  releaseAtTail(container: Element): void
  /** Drop every hold and every mark, for a session switch or the owner leaving. */
  releaseAll(): void
  /** The reader's chosen position, or null while that container is not held. */
  positionOf(container: Element): number | null
  /** The held position's revision: a growth consumer can tell new travel from an old record. */
  revisionOf(container: Element): number
  /** Record the reader's travel on a held container: his position, its revision and the floor it sat on. */
  rememberPosition(container: Element, top: number, floor: number): void
  /** Aim the hold at the end or away from it; a hold aimed at the end is the reader's own way back to it. */
  towardEnd(container: Element, aimed: boolean): void
  /** The same aim taken from a scrollbar drag's travel, which settles direction without re-reading the floor. */
  aimDrag(container: Element, aimed: boolean): void
  /** A press on a container's scrollbar strip: direction follows actual travel until release. */
  beginDrag(container: Element): void
  /** End the drag, settling the hold it was on; safe without one. */
  endDrag(): void
  /** Whether the container's scrollbar strip is pressed right now. */
  dragged(container: Element): boolean
  /** The scroll range (scrollHeight - clientHeight) the container has now. */
  floorOf(container: Element): number
  /** How close to its end the container's hold ends: a process body settles closer than the conversation. */
  releaseThreshold(container: Element): number
  /** Whether a tail reading came from the host pinning new growth rather than the reader travelling to the end. */
  hostGrowthPin(container: Element, floor: number, threshold: number): boolean
  /** Whether the reader made a moving intent anywhere after `since` (a performance.now() reading). */
  movedSince(since: number): boolean
  /** Note a moving intent now, for movedSince. */
  noteMove(): void
  /** Drop the containers the page took away, and their marks. */
  forgetDetached(): void
  /** Publish or take off the hold mark on the conversation scroller above a container. */
  syncHoldMark(container: Element): void
}

export interface ReaderHoldDeps {
  /** Hand a released conversation's follow back (scroll/handback.ts); the hand-back outlives the frame it began in. */
  handBack(container: Element, stillWanted: () => boolean): void
}

/**
 * Build one hold record for the engine.
 * @param deps - the hand-back the release at the tail asks for.
 */
export function createReaderHolds(deps: ReaderHoldDeps): ReaderHolds {
  /** The containers the reader holds: an intent was seen there and he has not come back to the end. A Set, so leaving the owner can take every mark off again. */
  const held = new Set<Element>()
  /** The position the reader chose on each held container; host writes to the tail never replace it. */
  const readerPositions = new WeakMap<Element, number>()
  /** Increments when a held container's position changes away from its tail. */
  const readerRevisions = new WeakMap<Element, number>()
  let nextReaderRevision = 1
  /** The scroll range (scrollHeight - clientHeight) when readerPositions was last recorded, to tell a host growth pin from reader travel. */
  const readerFloors = new WeakMap<Element, number>()
  /** The held containers the reader has since moved toward the end of: his own way back to it. */
  const heldTowardEnd = new WeakSet<Element>()
  /** The conversation scrollers carrying the hold mark, so leaving the owner can take every one off again. */
  const markedScrollers = new Set<Element>()
  let lastMovingIntentAt = 0
  let scrollbarDrag: Element | null = null

  /**
   * Drop the containers the page took away. A detached container never sends the
   * scroll that ends its hold, so an entry left in `held` would keep the whole
   * transcript under it reachable: a session switch replaces the conversation
   * subtree, and the holds taken on the old one are finished there.
   */
  function forgetDetached() {
    for (const container of [...held]) {
      if (container.isConnected) continue
      held.delete(container)
      readerPositions.delete(container)
      readerRevisions.delete(container)
      readerFloors.delete(container)
      heldTowardEnd.delete(container)
    }
    for (const scroller of [...markedScrollers]) {
      if (scroller.isConnected) continue
      scroller.removeAttribute(skin().readerHold)
      markedScrollers.delete(scroller)
    }
  }

  /** Publish the hold on the container's conversation scroller, where the waiting line's pin hangs (chat-wait.css); a flip there invalidates the conversation's subtree rather than the document (D9). A held container with no conversation scroller above it marks nothing. */
  function syncHoldMark(container: Element) {
    forgetDetached()
    const scroller = container.closest(CONVERSATION_SCROLL_SELECTOR)
    if (scroller === null) return
    let anyHeld = false
    for (const candidate of held) {
      if (candidate === scroller || scroller.contains(candidate)) {
        anyHeld = true
        break
      }
    }
    if (anyHeld) {
      scroller.setAttribute(skin().readerHold, '')
      markedScrollers.add(scroller)
      return
    }
    scroller.removeAttribute(skin().readerHold)
    markedScrollers.delete(scroller)
  }

  function floorOf(container: Element) {
    return Math.max(0, container.scrollHeight - container.clientHeight)
  }

  function hold(container: Element) {
    if (held.has(container)) return
    held.add(container)
    readerPositions.set(container, container.scrollTop)
    readerRevisions.set(container, nextReaderRevision)
    nextReaderRevision += 1
    readerFloors.set(container, floorOf(container))
    syncHoldMark(container)
  }

  function release(container: Element) {
    if (!held.has(container)) return
    holdDown(container)
    syncHoldMark(container)
  }

  /** Put the record down without touching the mark: the callers that change several containers mark once. */
  function holdDown(container: Element) {
    held.delete(container)
    readerPositions.delete(container)
    readerRevisions.delete(container)
    readerFloors.delete(container)
    heldTowardEnd.delete(container)
  }

  function releaseThreshold(container: Element) {
    return container.matches(PROCESS_BODY_SELECTOR) ? PROCESS_RELEASE_THRESHOLD_PX : FOLLOW_THRESHOLD_PX
  }

  function stillHeld(container: Element) {
    if (!held.has(container)) return false
    if (!heldTowardEnd.has(container)) return true
    const threshold = releaseThreshold(container)
    const floor = floorOf(container)
    if (floor - container.scrollTop > threshold) return true
    if (hostGrowthPin(container, floor, threshold)) {
      heldTowardEnd.delete(container)
      readerFloors.set(container, floor)
      return true
    }
    release(container)
    return false
  }

  function hostGrowthPin(container: Element, floor: number, threshold: number) {
    if (scrollbarDrag === container || floor - container.scrollTop > 0.5) return false
    const prevTop = readerPositions.get(container)
    const prevFloor = readerFloors.get(container)
    return prevTop !== undefined
      && prevFloor !== undefined
      && floor > prevFloor + 0.5
      && prevFloor - prevTop > threshold
  }

  function releaseAtTail(container: Element) {
    if (stillHeld(container)) return
    if (!container.matches(CONVERSATION_SCROLL_SELECTOR)) return
    deps.handBack(container, () => !held.has(container))
  }

  function releaseAll() {
    for (const container of held) holdDown(container)
    held.clear()
    endDrag()
    for (const scroller of markedScrollers) scroller.removeAttribute(skin().readerHold)
    markedScrollers.clear()
  }

  function rememberPosition(container: Element, top: number, floor: number) {
    if (floor - top <= 0.5) return
    if (readerPositions.get(container) !== top) {
      readerRevisions.set(container, nextReaderRevision)
      nextReaderRevision += 1
    }
    readerPositions.set(container, top)
    readerFloors.set(container, floor)
  }

  function towardEnd(container: Element, aimed: boolean) {
    if (!aimed) {
      heldTowardEnd.delete(container)
      return
    }
    heldTowardEnd.add(container)
    readerFloors.set(container, floorOf(container))
  }

  function aimDrag(container: Element, aimed: boolean) {
    if (aimed) heldTowardEnd.add(container)
    else heldTowardEnd.delete(container)
  }

  function beginDrag(container: Element) {
    scrollbarDrag = container
    document.addEventListener('pointerup', endDrag, true)
    document.addEventListener('pointercancel', endDrag, true)
    window.addEventListener('blur', endDrag)
  }

  function endDrag() {
    const dragged = scrollbarDrag
    scrollbarDrag = null
    document.removeEventListener('pointerup', endDrag, true)
    document.removeEventListener('pointercancel', endDrag, true)
    window.removeEventListener('blur', endDrag)
    if (dragged !== null && held.has(dragged)) releaseAtTail(dragged)
  }

  return {
    containers: () => [...held],
    held: (container) => held.has(container),
    hold,
    release,
    holdReader(container) {
      heldTowardEnd.delete(container)
      hold(container)
    },
    releaseReader: release,
    stillHeld,
    releaseAtTail,
    releaseAll,
    positionOf: (container) => readerPositions.get(container) ?? null,
    revisionOf: (container) => readerRevisions.get(container) ?? 0,
    rememberPosition,
    towardEnd,
    aimDrag,
    beginDrag,
    endDrag,
    dragged: (container) => scrollbarDrag === container,
    floorOf,
    releaseThreshold,
    hostGrowthPin,
    movedSince: (since) => lastMovingIntentAt > since,
    noteMove() {
      lastMovingIntentAt = performance.now()
    },
    forgetDetached,
    syncHoldMark,
  }
}

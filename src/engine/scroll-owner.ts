import { subscribeMutations } from './bus'
import { conversationSession, observeSession } from './host'
import { SCROLL_EASE_LEAD_PX, stopAllScrollEases } from './scroll-ease'
import { createScrollGestures } from './scroll/gestures'
import { createFollowHandBack } from './scroll/handback'
import { createReaderHolds } from './scroll/holds'
import { INTENT_TYPES } from './scroll/intent-shape'
import { forgetSubmission, noteBodyChanges } from './scroll/submission'
import { createScrollWriter } from './scroll/write'

/**
 * The chat area's scroll positions have one writer (D40): features ask, this module decides on the spring of scroll-ease.ts. Sources rank jump > fold > reader > composer > follow > process; a request below the ease running is refused, and composer, follow and process are refused while the reader holds the container. The reader source is his own position held under a stream's growth.
 * While content streams nothing here writes: the host's follow pins the end, and the follow feature slides what the pin pushed up (D95). The reader's own wheel stays the browser's and is only recorded (noteIntent), so the following sources stand down; the scroller above a held container carries skin().readerHold for the waiting line's pin.
 * The pieces live beside this file: the hold record in scroll/holds.ts, the gestures that write it in scroll/gestures.ts, the source ranks in scroll/source.ts, the hand-back in scroll/handback.ts, the submission pause in scroll/submission.ts and the writer in scroll/write.ts. What stays here is the assembly and the one claim per session.
 */

export { SCROLL_EASE_LEAD_PX }

export type { ScrollSource } from './scroll/source'
export { submissionHolds } from './scroll/submission'

/** How many features use the owner; its listeners live while one does. */
let members = 0
/** Bumped when the owner's listeners go: work begun by one installation ends with it. */
let ownerGeneration = 0
let stopSubmissionWatch: (() => void) | null = null
let stopSessionWatch: (() => void) | null = null
/** Per session: the id last claimed; observeSession releases its holds on a switch (D91). */
let sessionId: string | null = null

/** Stand the host's follow back up; a hand-back begun in an owner installation ends with it (scroll/handback.ts). */
export const handBackFollow = createFollowHandBack(() => ownerGeneration)

/** The reader's holds, the position and the mark each one carries (scroll/holds.ts). */
const holds = createReaderHolds({
  handBack(_container, stillHeld) {
    const generation = ownerGeneration
    handBackFollow({ stillWanted: () => generation === ownerGeneration && stillHeld() })
  },
})

/** The gestures that write the holds (scroll/gestures.ts). */
const gestures = createScrollGestures({ holds, claim: claimConversation })

/** The reader's chosen position, or null while that container is not held. */
export function readerScrollPosition(container: Element): number | null {
  return holds.positionOf(container)
}

/** The held position's revision: a growth consumer can tell new travel from an old record. */
export function readerScrollRevision(container: Element): number {
  return holds.revisionOf(container)
}

/**
 * Whether the reader holds this container: he made an intent there and has not come back within its end's threshold since. A position at the end does not end the hold, because the host's follow keeps writing it there; only his own move toward the end does (heldTowardEnd).
 */
export function readerHolds(container: Element) {
  return holds.stillHeld(container)
}

/** End the reader's hold on a container that no longer shows its own position (a folded body). */
export function releaseReader(container: Element) {
  holds.releaseReader(container)
}

/**
 * Take the reader's hold on a container without an intent event: a jump to a turn he picked is him choosing where to read, so the following sources stand down until his move toward the end or a position already at the end ends it.
 * @param container - the container the reader is now reading.
 */
export function holdReader(container: Element) {
  holds.holdReader(container)
}

/** Whether the reader made a moving intent anywhere after `since` (a performance.now() reading). */
export function readerMovedSince(since: number) {
  return holds.movedSince(since)
}

/** Per-session holds, gestures and submission pauses end even while old DOM stays mounted (D91). */
function releaseSession() {
  ownerGeneration += 1
  forgetSubmission()
  stopAllScrollEases()
  holds.releaseAll()
}

/**
 * Note which conversation the owner is working in, and drop what belonged to the previous one: the submission hold is armed by the rows a conversation renders, so left standing it would hold the stream slide down over the history the new conversation opens.
 */
function claimConversation() {
  const next = conversationSession()
  if (next === sessionId) return
  sessionId = next
  releaseSession()
}

/**
 * Use the owner while a feature is installed: its intent, scroll and
 * submission watches live while any feature does.
 * @returns leave.
 */
export function joinScrollOwner() {
  members += 1
  if (members === 1) {
    sessionId = conversationSession()
    stopSessionWatch = observeSession(() => claimConversation())
    for (const type of INTENT_TYPES) document.addEventListener(type, gestures.noteIntent, { capture: true, passive: true })
    window.addEventListener('scroll', gestures.noteScroll, { capture: true, passive: true })
    stopSubmissionWatch = subscribeMutations(document.body, { childList: true, subtree: true }, noteBodyChanges)
  }
  let left = false
  return () => {
    if (left) return
    left = true
    members -= 1
    if (members > 0) return
    for (const type of INTENT_TYPES) document.removeEventListener(type, gestures.noteIntent, true)
    window.removeEventListener('scroll', gestures.noteScroll, true)
    if (stopSubmissionWatch !== null) stopSubmissionWatch()
    stopSubmissionWatch = null
    stopSessionWatch?.()
    stopSessionWatch = null
    releaseSession()
    sessionId = null
  }
}

/**
 * The chat area's one writer: features ask here, and it decides from the source
 * ranks of scroll/source.ts and the spring of scroll-ease.ts. The ease running on
 * each container is its private WeakMap, so a spring that arrives on its own never
 * asks again and no container is held past the page.
 */
const writer = createScrollWriter({ readerHolds, claimConversation })

/** Put a container's position down now; false when a higher-ranked source holds it. */
export const writeScroll = writer.writeScroll
/** Walk a container's position toward a destination on the spring, replacing the ease running there. */
export const easeScrollFor = writer.easeScrollFor
/** Walk a container's position to its end, wherever the end goes. */
export const easeScrollToEndFor = writer.easeScrollToEndFor
/** End the ease running on a container, when it serves `source` (or whichever source, without one). */
export const stopScrollFor = writer.stopScrollFor

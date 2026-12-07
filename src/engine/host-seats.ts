/**
 * The host's element seats: every query the plugin makes for a host element, each
 * resolved once and kept while it stays the document's first match (D40).
 *
 * The shared body watch is what lets an absent seat be retried once per mutation
 * batch: one subscription serves every seat, and closeHostSeats drops it with the
 * generation that opened it.
 */

import { COMPOSER_INPUT_SELECTOR, CONVERSATION_SCROLL_SELECTOR, CONVERSATION_SESSION_ATTRIBUTE, CONVERSATION_SESSION_SELECTOR, PHASE_ATTRIBUTE } from '@dsh-smooth-chat/contracts/dom'
import { subscribeMutations } from './bus'
import { currentSessionId } from './host-services'
import { closestFrom } from './dom'

/** Whether `element` is still the document's first match: connected, matching itself, and with no earlier sibling subtree holding one. The walk is short for seats the host mounts once and replaces whole. */
function stillFirstMatch(element: Element, selector: string) {
  if (!element.isConnected || !element.matches(selector)) return false
  for (let node: Element | null = element; node !== null; node = node.parentElement) {
    for (let earlier = node.previousElementSibling; earlier !== null; earlier = earlier.previousElementSibling) {
      if (earlier.matches(selector) || earlier.querySelector(selector) !== null) return false
    }
  }
  return true
}

/** The batch count the one shared body watch has seen: an absent seat is retried once per batch. */
let matchEpoch = 0
/** Generation counter bumped on closeHostSeats so cached seats drop prior-generation nodes and re-arm on next read. */
let seatGeneration = 0
/** Whether the shared body watch is open. One is enough for every seat. */
let matchEpochWatched = false
/** Stops the shared body watch; the entry's teardown drops it with the generation that opened it. */
let stopMatchEpochWatch: (() => void) | null = null

/** Open the one body watch the cached seats read: the first seat lookup opens it lazily. */
function openMatchEpochWatch() {
  if (matchEpochWatched) return
  matchEpochWatched = true
  // The bump runs inside the batch's own callback, so a `beforePaint` reader
  // (D40) sees the batch's nodes and phase/session attribute transitions rather
  // than the previous batch's answer.
  stopMatchEpochWatch = subscribeMutations(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [PHASE_ATTRIBUTE, CONVERSATION_SESSION_ATTRIBUTE],
    beforePaint: true,
  }, () => {
    matchEpoch += 1
  })
}

/** Shared listeners for the page's active session id (D91). */
const sessionListeners = new Set<(sessionId: string | null) => void>()
let sessionLast: string | null = null
let stopSessionWatch: (() => void) | null = null

function closeSessionWatch() {
  if (stopSessionWatch !== null) stopSessionWatch()
  stopSessionWatch = null
  sessionListeners.clear()
}

/**
 * Drop the shared seat and session watches: the entry's teardown calls it, so a
 * page that gives the plugin back keeps no body subscription behind. A later
 * generation invalidates kept seats and opens its own watch on its first read.
 */
export function closeHostSeats() {
  if (stopMatchEpochWatch !== null) stopMatchEpochWatch()
  stopMatchEpochWatch = null
  matchEpochWatched = false
  seatGeneration += 1
  matchEpoch += 1
  closeSessionWatch()
}

/**
 * The first match of `selector`, resolved once and kept while it stays the first match (D40): repeated batches reuse it, and the document is queried again only when the host replaced the element or mounted one before it. An answer of "nothing matched" is kept for the rest of the batch and retried after a later one; one body watch serves every cached seat, and closeHostSeats drops it with the generation.
 */
export function cacheFirstMatch<T extends Element>(selector: string) {
  let kept: T | null = null
  let answered = false
  let seenEpoch = -1
  let seenGeneration = -1
  return () => {
    openMatchEpochWatch()
    if (seenGeneration !== seatGeneration) {
      kept = null
      answered = false
      seenGeneration = seatGeneration
      seenEpoch = matchEpoch
    } else if (seenEpoch !== matchEpoch) {
      if (kept === null) answered = false
      seenEpoch = matchEpoch
    }
    if (kept !== null && stillFirstMatch(kept, selector)) return kept
    if (kept === null && answered) return null
    kept = document.querySelector<T>(selector)
    answered = true
    return kept
  }
}

/** The session scroller: the element the host hangs its own follow off (D40). */
export const findConversationScroller = cacheFirstMatch<HTMLElement>(CONVERSATION_SCROLL_SELECTOR)

/** The composer's editable surface: the one element a draft is typed into. */
export const findComposerInput = cacheFirstMatch<HTMLElement>(COMPOSER_INPUT_SELECTOR)

/** The shown conversation: the element carrying its session id, and the id itself. */
const CONVERSATION_SESSION = `[${CONVERSATION_SESSION_ATTRIBUTE}]`

/** The shown conversation, kept while it stays the document's first match: a session switch mounts the next one, and an earlier match invalidates the kept element. */
export const findConversationSession = cacheFirstMatch<HTMLElement>(CONVERSATION_SESSION_SELECTOR)

export function closestConversationSession(node: EventTarget | null | undefined) {
  return closestFrom(node, CONVERSATION_SESSION)
}

/** A node outside conversations is shared UI; a retained inactive conversation owns no current stream (D3, D91). */
export function inCurrentConversation(node: Element) {
  const owner = closestConversationSession(node)
  return owner === null || owner === findConversationSession()
}

export function conversationSessionId(host: Element | null | undefined) {
  if (host === null || host === undefined) return null
  const id = host.getAttribute(CONVERSATION_SESSION_ATTRIBUTE)
  return typeof id === 'string' ? id : null
}

/**
 * The id of the session the page shows, or null while none is chosen (D91).
 *
 * The host services answer it when they are there, which is the id the shell
 * itself reads; the conversation element carries the same id and answers for an
 * older host, which is what keeps one build serving every version (D3).
 */
export function conversationSession(): string | null {
  return currentSessionId() ?? conversationSessionId(findConversationSession())
}

/**
 * Hear each session the page switches to, once per change (D91). One shared
 * bus subscription serves every listener so per-session states broadcast from a
 * single read per batch (D40).
 *
 * @returns unsubscribe.
 */
export function observeSession(onChange: (sessionId: string | null) => void): () => void {
  sessionListeners.add(onChange)
  if (stopSessionWatch === null) {
    sessionLast = conversationSession()
    stopSessionWatch = subscribeMutations(document.body, {
      beforePaint: true,
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [PHASE_ATTRIBUTE, CONVERSATION_SESSION_ATTRIBUTE],
    }, () => {
      matchEpoch += 1
      const next = conversationSession()
      if (next === sessionLast) return
      sessionLast = next
      for (const listener of [...sessionListeners]) {
        try {
          listener(next)
        } catch (error) {
          reportError(error)
        }
      }
    })
  }
  return () => {
    sessionListeners.delete(onChange)
    if (sessionListeners.size === 0 && stopSessionWatch !== null) {
      stopSessionWatch()
      stopSessionWatch = null
    }
  }
}

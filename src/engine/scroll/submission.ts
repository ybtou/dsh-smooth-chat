import { CHAT_RUNNING_SELECTOR, SIDEBAR_SLOT_SELECTOR, STREAMING_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { SUBMISSION_ROW_SELECTOR } from '../chat-dom'

/**
 * How long the stream slide stands down after a submission arrives: the host's
 * jump to a message just sent is deliberate, and its echo row (SUBMISSION_ROW_SELECTOR,
 * chat-dom.ts) is swapped for the real one about a second later, which moves the
 * position again.
 */
const SUBMISSION_HOLD_MS = 1200

/** Subtrees whose mutations are streaming tokens or sidebar chrome, never a user submission row. */
const NON_SUBMISSION_SUBTREE = `${SIDEBAR_SLOT_SELECTOR}, ${STREAMING_SELECTOR}, ${CHAT_RUNNING_SELECTOR}`

/** Until this moment the stream slide stands down: the reader's own message just arrived. */
let holdUntil = 0

/** Whether the stream slide (features/chat-follow/chat-follow.ts) stands down for the reader's own message right now. */
export function submissionHolds() {
  return performance.now() < holdUntil
}

/** Drop the hold: a session switch must not carry the previous conversation's submission into the next one. */
export function forgetSubmission() {
  holdUntil = 0
}

function hasSubmissionNode(nodes: NodeList) {
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i]
    if (node instanceof Element && (node.matches(SUBMISSION_ROW_SELECTOR) || node.querySelector(SUBMISSION_ROW_SELECTOR) !== null)) {
      return true
    }
  }
  return false
}

/** Every observed change of the body: a submission's arrival. */
export function noteBodyChanges(records: MutationRecord[]) {
  for (let i = 0; i < records.length; i += 1) {
    const record = records[i]
    if (record.addedNodes.length === 0 && record.removedNodes.length === 0) continue
    if (record.target instanceof Element && record.target.closest(NON_SUBMISSION_SUBTREE) !== null) continue
    if (hasSubmissionNode(record.addedNodes) || hasSubmissionNode(record.removedNodes)) {
      holdUntil = performance.now() + SUBMISSION_HOLD_MS
      return
    }
  }
}
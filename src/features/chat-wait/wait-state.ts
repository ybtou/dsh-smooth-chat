/**
 * When the model has kept the reader waiting, read off the host's chat
 * snapshot. The wait counts from the moment the move went back to the model,
 * not from the turn's first message, so the minutes a tool spent never count
 * against the model.
 *
 * Ported from dsh-claude-style's chat-wait/wait-state.ts (MIT, see NOTICE.md).
 * Pure: no DOM, no service handle — it is given a snapshot and a clock, which
 * is what makes it testable and what keeps it out of the frame's read phase.
 */

import type { HostChatSnapshot, HostSessionStatsProjection, HostTurn } from '@dsh-smooth-chat/contracts/services'

/** The shortest a wait runs before it reads as the model not answering; the session's own pace stretches the margin past this. */
export const WAIT_OVERTIME_MS = 10_000

/**
 * The margin a wait runs past before the badge stands.
 *
 * Twice the session's average time to first token, never under the floor. A
 * model whose first token takes a quarter minute is at work through that
 * stretch, and the floor alone would call every such turn unresponsive.
 *
 * @param stats - the session's settled statistics, or null while it has none.
 * @returns the margin in milliseconds.
 */
export function overtimeMargin(stats: HostSessionStatsProjection | null): number {
  if (stats === null || !(stats.ttftSteps > 0)) return WAIT_OVERTIME_MS
  return Math.max(2 * (stats.ttftMs / stats.ttftSteps), WAIT_OVERTIME_MS)
}

/**
 * Where a wait first seen at `now` began.
 *
 * Before the model has written anything in the turn, the wait is the turn's own,
 * from its start; after that the move came back the moment the page saw the wait
 * begin, which is as close as the snapshot says.
 *
 * @param turn - the open turn.
 * @param now - the clock this pass read.
 * @returns the instant the wait began.
 */
export function waitStart(turn: HostTurn, now: number) {
  const wrote = turn.steps.some(step => {
    const assistant = step.data.get('assistant-step')
    return assistant !== undefined && assistant.blocks.length > 0
  })
  return !wrote && turn.start !== undefined ? turn.start.time : now
}

/**
 * The newest open turn of a snapshot, the one the running row speaks for.
 *
 * @param snapshot - the session's chat snapshot.
 * @returns that turn, or undefined while none is open.
 */
export function openTurn(snapshot: HostChatSnapshot): HostTurn | undefined {
  let found: HostTurn | undefined
  for (const turn of snapshot.timeline.turns.values()) {
    if (turn.status !== 'open') continue
    if (found === undefined || turn.turn > found.turn) found = turn
  }
  return found
}

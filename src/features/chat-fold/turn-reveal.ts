/**
 * The entrance a folded turn's rows get when the reader opens it.
 *
 * A turn's process row opens no body: the host keeps every member row in the
 * document and hides it with `data-turn-process-hidden`, then removes that
 * attribute from all of them in one commit. There is no box to grow, which is why
 * the glide leaves this control alone (fold-glide.ts skips it) — a height roll here
 * would have to be invented across dozens of unrelated flow items.
 *
 * What is left to animate is the arrival itself: the rows rise into place and fade
 * in together, the same two pixels the disclosure entrance uses (fold-motion.css).
 * It draws with the Web Animations API on opacity and translate, so it stays off
 * the layout and off the frame budget the follow needs.
 */

import { subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { TURN_PROCESS_HIDDEN_ATTRIBUTE } from '@dsh-smooth-chat/contracts/dom'
import { motionMs } from '../../shared/motion'

/** How long the rows take to arrive: the stream fade's own token, so an opening reads like the rest. */
const REVEAL_MS = motionMs('--dsh-claude-duration-stream-fade')
/**
 * The most rows one opening animates. A long turn reveals dozens at once, and a
 * hundred animations is a stall rather than an entrance; past this the rows stand
 * as the host drew them, which is what the reader had before.
 */
const REVEAL_ROWS_LIMIT = 24

/** Watch for a fold opening and let its rows arrive. */
export function installTurnReveal() {
  const stopMutations = subscribeMutations(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: [TURN_PROCESS_HIDDEN_ATTRIBUTE],
    attributeOldValue: true,
  }, (records) => {
    const revealed: HTMLElement[] = []
    for (const record of records) {
      // A row that lost the mark is one the fold just showed; a row that gained
      // it is the fold closing, and there is nothing left to animate once the
      // host takes the row's layout away in the same commit.
      if (record.oldValue === null) continue
      const row = record.target
      if (!(row instanceof HTMLElement)) continue
      if (row.hasAttribute(TURN_PROCESS_HIDDEN_ATTRIBUTE)) continue
      revealed.push(row)
    }
    if (revealed.length === 0 || revealed.length > REVEAL_ROWS_LIMIT) return
    for (const row of revealed) {
      row.animate(
        [{ opacity: 0, translate: '0 -2px' }, { opacity: 1, translate: '0 0' }],
        { duration: REVEAL_MS, easing: 'linear', fill: 'none' },
      )
    }
  })
  return () => stopMutations()
}

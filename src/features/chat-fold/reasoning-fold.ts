import { subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { collectFoldRows, createFoldScheduler } from './fold-scheduler'
import { EXPANDED_ATTRIBUTE, ROW_PHASE_ATTRIBUTE, THINK_ROW_SELECTOR } from '@dsh-smooth-chat/contracts/dom'

/* Host ReasoningRow starts collapsed; phase and expanded state are its contract (D3).
   onRows precedes automatic presses so the reasoning window sees the same batch. */
export function createReasoningFold(onRows?: (rows: readonly Element[]) => void) {
  const scheduler = createFoldScheduler({
    selector: THINK_ROW_SELECTOR,
    phase: row => row.getAttribute(ROW_PHASE_ATTRIBUTE) ?? '',
    rows: () => document.querySelectorAll(THINK_ROW_SELECTOR),
    onRows,
    // A thinking row is never pressed for the reader: it starts folded and
    // stays as he left it, running or done. The stream below still follows a
    // row he opens himself (reasoning-stream.ts windows any running, expanded
    // row), so "逐字跟随" is what he sees once he looks, not a row that opens
    // on its own.
    press: () => null,
  })
  const stopMutations = subscribeMutations(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [ROW_PHASE_ATTRIBUTE, EXPANDED_ATTRIBUTE],
  }, records => {
    collectFoldRows(records, THINK_ROW_SELECTOR, scheduler.add)
    scheduler.schedule()
  })
  scheduler.refresh()
  return () => {
    stopMutations()
    scheduler.stop()
  }
}

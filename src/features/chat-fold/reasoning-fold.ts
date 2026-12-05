import { subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { EXPANDED_ATTRIBUTE, ROW_PHASE_ATTRIBUTE, RUNNING_STATE, THINK_ROW_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { readMotion, subscribeMotion } from '../model-seat/settings'
import { collectFoldRows, createFoldScheduler } from './fold-scheduler'
import { thinkRowControl } from './reasoning-row'

/* Host ReasoningRow starts collapsed; phase and expanded state are its contract (D3).
   onRows precedes automatic presses so the reasoning window sees the same batch. */
export function createReasoningFold(onRows?: (rows: readonly Element[]) => void) {
  // The reader's own answer to "should a thinking row open by itself". Read once
  // at install and kept current by the panel: the switch acts on the next batch
  // rather than on the next reload.
  let autoOpen = readMotion().reasoningAutoOpen
  const scheduler = createFoldScheduler({
    selector: THINK_ROW_SELECTOR,
    phase: row => row.getAttribute(ROW_PHASE_ATTRIBUTE) ?? '',
    rows: () => document.querySelectorAll(THINK_ROW_SELECTOR),
    onRows,
    // Off, a thinking row is never pressed for the reader: it starts folded and
    // stays as he left it. On, a row the model is working in opens itself and a
    // finished one folds back. Either way the stream below follows any running,
    // expanded row (reasoning-stream.ts windows it), so the reader who opens one
    // himself always sees the text step.
    press: (row) => {
      if (!autoOpen) return null
      const phase = row.getAttribute(ROW_PHASE_ATTRIBUTE) ?? ''
      const wanted = phase === RUNNING_STATE
      if (row.hasAttribute(EXPANDED_ATTRIBUTE) === wanted) return null
      const control = thinkRowControl(row)
      if (control === null) return null
      return {
        control,
        state: phase,
        settled: () => row.hasAttribute(EXPANDED_ATTRIBUTE) === wanted,
      }
    },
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
  const stopMotion = subscribeMotion((next) => {
    if (next.reasoningAutoOpen === autoOpen) return
    autoOpen = next.reasoningAutoOpen
    // Re-plan every row now: a switch that only took effect on the next batch
    // would look broken to the reader who just moved it.
    scheduler.refresh()
  })
  scheduler.refresh()
  return () => {
    stopMotion()
    stopMutations()
    scheduler.stop()
  }
}

import { mutationSubscriptionSet, mutationSubscriptions } from './table'
import type { MutationSubscription } from './table'
import { selectedRecords } from './selection'
import { profileSink, profiling, subscriptionShape } from '../profiler'

/**
 * Handing one batch's records to the subscriptions that hear them, in the order
 * they were made. Small batches dispatch before paint; large ones (a session
 * switch mounting a whole conversation) are cut into 8ms slices, except the
 * subscriptions whose writes that frame's paint already reads.
 */

/** Weight records plus bounded direct-child counts; large mounts defer without a deep subtree scan. */
const SYNC_BATCH_WEIGHT = 100
/** How long one deferred slice may run before the rest waits for the next task. */
const DISPATCH_BUDGET_MS = 8

/** One batch waiting for its deferred turn; `cursor` is the subscription it stopped before. */
interface DeferredBatch {
  records: MutationRecord[]
  audience: MutationSubscription[]
  cursor: number
}

const deferredBatches: DeferredBatch[] = []
let dispatchTimer: ReturnType<typeof setTimeout> | null = null

/** The cost a batch is read as (see SYNC_BATCH_WEIGHT). */
function batchWeight(records: MutationRecord[]) {
  let weight = 0
  for (const record of records) {
    weight += 1
    for (const node of record.addedNodes) {
      if (node instanceof Element) weight += 1 + Math.min(node.childElementCount, 128)
    }
  }
  return weight
}

/** Give the deferred batches their next slice, once the task that made them has painted. */
function scheduleDispatch() {
  if (dispatchTimer !== null || deferredBatches.length === 0) return
  dispatchTimer = setTimeout(dispatchSlices, 0)
}

/** Run deferred callbacks until the slice's budget is spent, then wait for the next task. */
function dispatchSlices() {
  dispatchTimer = null
  const started = performance.now()
  while (deferredBatches.length > 0) {
    const batch = deferredBatches[0]
    while (batch.cursor < batch.audience.length) {
      const subscription = batch.audience[batch.cursor++]
      // A subscription removed before its turn hears nothing more.
      if (!mutationSubscriptionSet.has(subscription)) continue
      const selected = selectedRecords(subscription, batch.records)
      // One subscriber's error must neither stop the others nor vanish (D12).
      if (selected.length > 0) runSubscriber(subscription, selected)
      // Selecting from a large batch costs time even when nothing is selected,
      // so the budget is read after every turn; the cursor already points past
      // this subscription, and the next slice resumes in delivery order.
      if (performance.now() - started >= DISPATCH_BUDGET_MS) {
        scheduleDispatch()
        return
      }
    }
    deferredBatches.shift()
  }
}

/** Hand one subscription the records it selects, isolating its failure from the rest (D12). */
function deliver(subscription: MutationSubscription, records: MutationRecord[]) {
  const selected = selectedRecords(subscription, records)
  if (selected.length === 0) return
  runSubscriber(subscription, selected)
}

/** Run one subscriber's callback, timed when a profiling pane is mounted. */
function runSubscriber(subscription: MutationSubscription, selected: MutationRecord[]) {
  if (!profiling()) {
    try { subscription.callback(selected) } catch (error) { reportError(error) }
    return
  }
  const started = performance.now()
  try { subscription.callback(selected) } catch (error) { reportError(error) }
  profileSink.callback(subscriptionShape(subscription.options), performance.now() - started)
}

export function routeRecords(records: MutationRecord[], audience: MutationSubscription[] = mutationSubscriptions.slice()) {
  // A batch a session switch mounts is scanned after the paint: its callbacks
  // are idempotent passes, and nothing the reader is looking at in that frame
  // is drawn by them. A subscription whose writes the paint reads asks for
  // `beforePaint` and runs now (D40's consequence names both timings).
  if (batchWeight(records) > SYNC_BATCH_WEIGHT) {
    const deferred: MutationSubscription[] = []
    for (const subscription of audience) {
      // A subscription an earlier callback in this batch removed hears nothing more.
      if (!mutationSubscriptionSet.has(subscription)) continue
      if (subscription.options.beforePaint === true) deliver(subscription, records)
      else deferred.push(subscription)
    }
    if (deferred.length > 0) {
      deferredBatches.push({ records, audience: deferred, cursor: 0 })
      scheduleDispatch()
    }
    return
  }
  for (const subscription of audience) {
    // A subscription an earlier callback in this batch removed hears nothing more.
    if (!mutationSubscriptionSet.has(subscription)) continue
    deliver(subscription, records)
  }
}

/**
 * Drop the batches still waiting and their timer. Called when the last
 * subscription leaves: nothing is left to hear them, and scanning a page no
 * feature watches any more is work without a reader.
 */
export function dropDeferred() {
  deferredBatches.length = 0
  if (dispatchTimer !== null) {
    clearTimeout(dispatchTimer)
    dispatchTimer = null
  }
}
import { mutationSubscriptions, mutationSubscriptionSet } from './table'
import type { MutationOptions, MutationSubscription } from './table'
import { dropDeferred, routeRecords } from './dispatch'

/**
 * The one MutationObserver the bus keeps. Every subscription's target and
 * options are merged into the attachment, re-attached only when that union
 * changes, and records the previous attachment gathered are routed to the
 * subscriptions that predate the change.
 */

/** Last attached options, used to avoid disconnecting an unchanged shared observer. */
let observedInits = new Map<Node, string>()
let mutationObserver: MutationObserver | null = null

function mergedObserverOptions() {
  const merged = new Map<Node, MutationObserverInit>()
  for (const { target, options } of mutationSubscriptions) {
    const into = merged.get(target) ?? {}
    if (options.childList === true) into.childList = true
    if (options.characterData === true) into.characterData = true
    if (options.characterDataOldValue === true) into.characterDataOldValue = true
    if (options.subtree === true) into.subtree = true
    if (options.attributeOldValue === true) into.attributeOldValue = true
    if (options.attributes === true && options.attributeFilter === undefined) {
      into.attributes = true
      delete into.attributeFilter
      merged.set(target, into)
      continue
    }
    if (options.attributeFilter !== undefined && !(into.attributes === true && into.attributeFilter === undefined)) {
      into.attributeFilter = [...new Set([...(into.attributeFilter ?? []), ...options.attributeFilter])]
    }
    merged.set(target, into)
  }
  for (const init of merged.values()) if (init.attributeFilter === undefined) delete init.attributeFilter
  return merged
}

/** Attach the observer to every subscribed target with the union of their options. */
function refreshMutationObserver(joining?: MutationSubscription) {
  const pending = mutationObserver?.takeRecords() ?? []
  const merged = mergedObserverOptions()
  const unchanged = mutationObserver !== null && merged.size === observedInits.size &&
    [...merged].every(([target, init]) => observedInits.get(target) === JSON.stringify(init))
  if (!unchanged) mutationObserver?.disconnect()
  if (mutationSubscriptions.length === 0) {
    mutationObserver = null
    observedInits.clear()
    // Nothing is left to hear the queued batches: drop them rather than scan a
    // page no feature is watching any more.
    dropDeferred()
  } else {
    if (mutationObserver === null) mutationObserver = new MutationObserver(records => routeRecords(records))
    if (!unchanged) {
      for (const [target, init] of merged) mutationObserver.observe(target, init)
      observedInits = new Map([...merged].map(([target, init]) => [target, JSON.stringify(init)]))
    }
  }
  // Records the old attachment had gathered still belong to their subscribers,
  // and only to those: a subscription made after the change hears none of it.
  if (pending.length > 0) {
    const audience = mutationSubscriptions.filter(subscription => subscription !== joining)
    queueMicrotask(() => routeRecords(pending, audience))
  }
}

/** Subscribe to selected mutations; returned function unsubscribes. */
export function subscribeMutations(target: Node, options: MutationOptions, callback: (records: MutationRecord[]) => void) {
  const subscription: MutationSubscription = { target, options, callback }
  mutationSubscriptions.push(subscription)
  mutationSubscriptionSet.add(subscription)
  refreshMutationObserver(subscription)
  return () => {
    const at = mutationSubscriptions.indexOf(subscription)
    if (at === -1) return
    mutationSubscriptions.splice(at, 1)
    mutationSubscriptionSet.delete(subscription)
    refreshMutationObserver()
  }
}
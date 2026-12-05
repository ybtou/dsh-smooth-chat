import { skin } from '../skin'
import { rememberAdditions } from './additions'
import type { MutationSubscription } from './table'

/**
 * Which of a batch's records one subscription hears. The answers that depend
 * only on the batch (its kinds, its attribute names, its additions) are cached
 * per batch and shared, because every subscription asks them of the same one.
 */

/** Cache containment per record/target so shared batches avoid repeated ancestor walks. */
const containment = new WeakMap<MutationRecord, Map<Node, boolean>>()

/** Cache quiet classification per record, shared across subscriptions. */
const quietVerdicts = new WeakMap<MutationRecord, boolean>()

/** Quiet records occur inside marked containers or add/remove only marked nodes. */
function isQuietRecord(record: MutationRecord) {
  // The target is the node the change happened on: an element for a child
  // list or an attribute, and the text node itself for a character change —
  // which is why the parent is asked as well.
  const target = record.target instanceof Element ? record.target : record.target.parentElement
  if (target !== null && target.closest('[' + skin().quiet + ']') !== null) return true
  if (record.addedNodes.length === 0 && record.removedNodes.length === 0) return false
  for (const node of record.addedNodes) {
    if (!(node instanceof Element) || !node.hasAttribute(skin().quiet)) return false
  }
  for (const node of record.removedNodes) {
    if (!(node instanceof Element) || !node.hasAttribute(skin().quiet)) return false
  }
  return true
}

/** The page-wide targets: a node detached in the batch still reports to them, as it would to their own observer. */
function pageWide(target: Node) {
  return target === document || target === document.documentElement || target === document.body
}

/** Whether `record.target` sits inside `target`, answered once per record and target. */
function sitsInside(target: Node, record: MutationRecord) {
  let perTarget = containment.get(record)
  if (perTarget === undefined) {
    perTarget = new Map()
    containment.set(record, perTarget)
  }
  const known = perTarget.get(target)
  if (known !== undefined) return known
  const inside = target.contains(record.target)
  perTarget.set(target, inside)
  return inside
}

/** Whether a subscription's own options select this record. */
function selects(subscription: MutationSubscription, record: MutationRecord) {
  const options = subscription.options
  if (record.type === 'childList' && options.childList !== true) return false
  if (record.type === 'characterData' && options.characterData !== true) return false
  if (record.type === 'attributes') {
    const filter = options.attributeFilter
    if (options.attributes !== true && filter === undefined) return false
    if (filter !== undefined && !filter.includes(record.attributeName ?? '')) return false
  }
  const target = subscription.target
  if (record.target !== target) {
    if (options.subtree !== true) return false
    if (!sitsInside(target, record) && !(pageWide(target) && !record.target.isConnected)) return false
  }
  if (options.skipQuiet !== true) return true
  const known = quietVerdicts.get(record)
  if (known !== undefined) return !known
  const quiet = isQuietRecord(record)
  quietVerdicts.set(record, quiet)
  return !quiet
}

/**
 * The records one subscription selects out of a batch. Every match registry
 * asks the same body child-list question of the same batch, so that answer is
 * one array: the additions derived from it are then gathered once, not once
 * per registry (a session switch mounts a whole conversation in one batch).
 */
const bodyChildListSelections = new WeakMap<MutationRecord[], MutationRecord[]>()

function bodyChildListOnly(subscription: MutationSubscription) {
  const options = subscription.options
  return subscription.target === document.body &&
    options.childList === true && options.subtree === true &&
    options.characterData !== true && options.characterDataOldValue !== true &&
    options.attributes !== true && options.attributeFilter === undefined &&
    options.attributeOldValue !== true && options.skipQuiet !== true && options.beforePaint !== true
}

interface BatchShape {
  childList: boolean
  characterData: boolean
  attributes: Set<string> | null
}

/** One batch's kinds and attribute names, shared by every subscription and deferred slice. */
const batchShapes = new WeakMap<MutationRecord[], BatchShape>()
function shapeOf(records: MutationRecord[]): BatchShape {
  const known = batchShapes.get(records)
  if (known !== undefined) return known
  const shape: BatchShape = { childList: false, characterData: false, attributes: null }
  for (const record of records) {
    if (record.type === 'childList') shape.childList = true
    else if (record.type === 'characterData') shape.characterData = true
    else (shape.attributes ??= new Set()).add(record.attributeName ?? '')
  }
  batchShapes.set(records, shape)
  return shape
}

/** Reject a subscription without filtering the batch when no record kind can match. */
function mayMatchBatch(subscription: MutationSubscription, records: MutationRecord[]) {
  const shape = shapeOf(records)
  const options = subscription.options
  if (shape.childList && options.childList === true) return true
  if (shape.characterData && options.characterData === true) return true
  if (shape.attributes === null) return false
  if (options.attributes === true && options.attributeFilter === undefined) return true
  return options.attributeFilter?.some(name => shape.attributes!.has(name)) ?? false
}

/** The records this subscription hears out of one batch, in batch order. */
export function selectedRecords(subscription: MutationSubscription, records: MutationRecord[]) {
  if (!mayMatchBatch(subscription, records)) return []
  const bodyOnly = bodyChildListOnly(subscription)
  const known = bodyOnly ? bodyChildListSelections.get(records) : undefined
  if (known !== undefined) return known
  const selected = records.filter(record => selects(subscription, record))
  if (bodyOnly) bodyChildListSelections.set(records, selected)
  // One batch answers every subscriber with the same additions, so a feature
  // reading them (batchAdditions) does not walk the records a second time.
  if (selected.length > 0) rememberAdditions(selected, records)
  return selected
}
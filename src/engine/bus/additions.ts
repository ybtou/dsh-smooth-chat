/**
 * The additions one batch brought, computed once for every reader of it. A
 * session switch mounts a whole conversation in one batch and each match
 * registry asks the same question of it; this module answers it once.
 */

/**
 * What every match registry derives from one batch: the additions gathered
 * once, the position each holds, and whether anything left. A session switch
 * mounts a whole conversation in one batch, and every registry asks the same
 * of it; the shapes below are computed once for all of them.
 */
interface BatchAdditions {
  added: Element[]
  addedAt: Map<Element, number>
  placedIn: Element | null
  removed: boolean
}

const additionsByBatch = new WeakMap<MutationRecord[], BatchAdditions>()

/** Gather the batch's element additions once; a carrier the batch also added is left to its carrier's walk. */
function additionsOf(records: MutationRecord[]): BatchAdditions {
  const known = additionsByBatch.get(records)
  if (known !== undefined) return known
  const batch = new Set<Element>()
  let removed = false
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node instanceof Element) batch.add(node)
    }
    if (record.removedNodes.length > 0) removed = true
  }
  const added = [...batch]
  const addedAt = new Map<Element, number>(added.map((node, index): [Element, number] => [node, index]))
  // The element the addition went into, asked the same way as the node.
  let placedIn: Element | null = null
  for (const record of records) {
    if (record.addedNodes.length === 0 || !(record.target instanceof Element)) continue
    placedIn = record.target
  }
  const summary = { added, addedAt, placedIn, removed }
  additionsByBatch.set(records, summary)
  return summary
}

/**
 * The elements one batch added, its position and whether anything left (D40).
 * Every subscriber of the batch reads the same object: the additions are walked
 * once for the registries, and a feature asking here does not walk the records
 * again. Read it in the callback the records arrived in — the set describes that
 * batch alone.
 */
export function batchAdditions(records: MutationRecord[]): BatchAdditions {
  return additionsOf(records)
}

/**
 * Hand the batch's additions to the selection the routing just made, so a
 * feature reading them out of those records does not walk them a second time.
 */
export function rememberAdditions(selected: MutationRecord[], records: MutationRecord[]) {
  additionsByBatch.set(selected, additionsOf(records))
}
import { batchAdditions } from './additions'
import { subscribeMutations } from './subscriptions'

/**
 * Reference-counted element sets per selector, kept current by the bus's child
 * list records so a frame pass reads one without querying the page (D40).
 */

/** Reference-counted live selector registry; query on creation/arrival, not every pass (D40). */
export interface MatchList<T extends Element> {
  /**
   * The matches right now, in document order; the same array until a match
   * changes. An arrival is seen once the bus has delivered its record — every
   * reader here reads inside a frame pass or a resize callback, both of which
   * run after the batch — while a departure is settled on the read itself.
   */
  all(): T[]
  /** Drop this reader; the registry leaves with its last reader. */
  release(): void
}

interface MatchRegistry {
  items: Set<Element>
  /** The document-ordered array handed out, or null while the set has changed since the last read. */
  ordered: Element[] | null
  /** Readers told of a change in the batch's own callback, before the browser computes style. */
  listeners: Set<() => void>
  readers: number
  stop: () => void
}

const matchRegistries = new Map<string, MatchRegistry>()

/** Document order, so `all()[0]` is the first match in the page, as a query returns it. */
function byDocumentOrder(left: Element, right: Element) {
  return (left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 ? -1 : 1
}

function registryFor(selector: string): MatchRegistry {
  const kept = matchRegistries.get(selector)
  if (kept !== undefined) {
    kept.readers += 1
    return kept
  }
  const registry: MatchRegistry = {
    items: new Set(document.querySelectorAll(selector)),
    ordered: null,
    listeners: new Set(),
    readers: 1,
    // Only added nodes are examined, and an element that left the document is
    // dropped by the next read: a removal needs no walk of the whole set. The
    // skin's quiet writes are heard too — its own synthetic placeholder is a
    // match — and the check on them is one `matches` per topmost added node.
    // A batch may bring in an element before the page has attached it, and that
    // element is kept as a match: a pass that follows reads the registry, and the
    // hint drawn into a card being rebuilt has to stand by then. The element the
    // addition went into answers as the node does: that card is there already.
    stop: () => {},
  }
  registry.stop = subscribeMutations(document.body, { childList: true, subtree: true }, records => {
    const summary = batchAdditions(records)
    let changed = false
    // A subtree the batch removed leaves the registry now, not at a later read:
    // a selector no pass reads again would otherwise hold the whole transcript
    // of a switched-away session for the rest of the page's life. The pruning
    // runs before this batch's additions, so a node the page moved stays.
    // Only a match leaving changes the set: the host removes nodes in nearly
    // every batch while a session mounts or streams, and a listener woken by an
    // unrelated removal re-measures the page in a frame that is already paying
    // for a style pass over the whole transcript.
    if (summary.removed) {
      const removedRoots: Element[] = []
      for (const record of records) {
        for (const node of record.removedNodes) {
          if (node instanceof Element) removedRoots.push(node)
        }
      }
      if (removedRoots.length > 0) {
        const connectedRoots = removedRoots.filter(root => root.isConnected)
        for (const item of registry.items) {
          // A disconnected root cannot contain an item still in the document.
          const roots = item.isConnected ? connectedRoots : removedRoots
          for (const root of roots) {
            if (root === item || root.contains(item)) {
              registry.items.delete(item)
              changed = true
              break
            }
          }
        }
      }
    }
    // A node the page has not attached yet is still asked of itself: it may
    // already be the card it will stand in (see this registry's note above).
    const added = summary.added
    const addedAt = summary.addedAt
    const placedIn = summary.placedIn
    for (let at = 0; at < added.length; at += 1) {
      const node = added[at]
      let carried = false
      for (let parent = node.parentElement; parent !== null; parent = parent.parentElement) {
        const earlier = addedAt.get(parent)
        if (earlier !== undefined && earlier < at) {
          carried = true
          break
        }
      }
      if (carried) continue
      // A node the page has not attached yet is asked of itself: it may already
      // be the card it will stand in.
      if (!node.isConnected && (node.matches(selector) || placedIn?.matches(selector) === true)) {
        registry.items.add(node)
        changed = true
        continue
      }
      if (node.matches(selector)) {
        registry.items.add(node)
        changed = true
      }
      const found = node.querySelectorAll(selector)
      for (let index = 0; index < found.length; index += 1) {
        registry.items.add(found[index])
        changed = true
      }
    }
    if (changed) {
      registry.ordered = null
      // A listener that leaves or joins here changes the set for the next batch only.
      for (const listener of [...registry.listeners]) {
        try {
          listener()
        } catch (error) {
          reportError(error)
        }
      }
    }
  })
  matchRegistries.set(selector, registry)
  return registry
}

/**
 * Read one selector's matches through a shared registry (D40). The list is
 * resolved once and kept current by the bus's child list records, so a pass
 * reads it without walking the document.
 *
 * @param onChange - told of every batch that changed the set, in that batch's
 *        own callback: the task the host changed the page in still reads the
 *        page as it was, and the next frame reads it with the change.
 */
export function observeMatches<T extends Element>(selector: string, onChange?: () => void): MatchList<T> {
  const registry = registryFor(selector)
  if (onChange !== undefined) registry.listeners.add(onChange)
  let released = false
  return {
    all() {
      if (registry.ordered !== null && registry.ordered.every(item => item.isConnected)) return registry.ordered as T[]
      // An element that left the document is no match, whether or not this
      // reader's own task has been handed the removal record yet.
      registry.ordered = [...registry.items].filter(item => item.isConnected).sort(byDocumentOrder)
      registry.items = new Set(registry.ordered)
      return registry.ordered as T[]
    },
    release() {
      if (released) return
      released = true
      if (onChange !== undefined) registry.listeners.delete(onChange)
      registry.readers -= 1
      if (registry.readers > 0) return
      registry.stop()
      matchRegistries.delete(selector)
    },
  }
}
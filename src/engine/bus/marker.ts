import { subscribeMutations } from './subscriptions'

/**
 * The elements carrying one marker — an attribute or a class the host adds to
 * nodes already standing (D40). The shared match registry follows child lists
 * alone, so a marker that arrives by attribute is missed there; this watcher
 * subscribes to the attribute names the selector reads.
 */

/**
 * The attribute names a selector's matching turns on, so the marker's
 * subscription watches those and nothing else. A marker with neither an
 * attribute nor a class has no arrival to hear and is refused here.
 */
function markerAttributes(selector: string): string[] {
  const names = new Set<string>()
  for (const match of selector.matchAll(/\[\s*([\w-]+)/g)) names.add(match[1])
  if (/(^|[\s,>+~])\./.test(selector)) names.add('class')
  if (names.size === 0) throw new Error(`observeMarker: "${selector}" names no attribute or class, so no arrival can be watched`)
  return [...names]
}

/** The elements a marker sits on, kept current as the marker arrives and leaves (D40). */
export interface MarkerList<T extends Element> {
  all(): readonly T[]
  release(): void
}

/**
 * Read the elements carrying one marker — an attribute or a class the host adds
 * to nodes already standing (D40). The shared match registry follows child
 * lists alone, so a marker that arrives by attribute is missed there; this
 * subscription watches the attribute names the selector reads and answers with
 * the elements carrying it, sorted by nothing the caller may depend on.
 */
export function observeMarker<T extends Element>(selector: string, onChange?: () => void): MarkerList<T> {
  const matches = new Set<Element>(document.querySelectorAll(selector))
  const stop = subscribeMutations(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: markerAttributes(selector),
  }, records => {
    let changed = false
    for (const record of records) {
      if (record.type === 'attributes') {
        const target = record.target
        if (!(target instanceof Element)) continue
        if (target.matches(selector)) {
          if (!matches.has(target)) {
            matches.add(target)
            changed = true
          }
        } else if (matches.delete(target)) {
          changed = true
        }
        continue
      }
      // A removal drops the node now; what stood under it is dropped by the read
      // below, which keeps a subtree taken away from holding the transcript.
      for (const node of record.removedNodes) {
        if (!(node instanceof Element)) continue
        if (matches.delete(node)) changed = true
        for (const item of matches) {
          if (item.isConnected && !node.isConnected) continue
          if (node.contains(item)) {
            matches.delete(item)
            changed = true
          }
        }
      }
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue
        if (node.matches(selector) && !matches.has(node)) {
          matches.add(node)
          changed = true
        }
        for (const found of node.querySelectorAll(selector)) {
          if (!matches.has(found)) {
            matches.add(found)
            changed = true
          }
        }
      }
    }
    if (changed) onChange?.()
  })
  return {
    all() {
      for (const element of matches) if (!element.isConnected) matches.delete(element)
      return [...matches] as T[]
    },
    release() {
      stop()
      matches.clear()
    },
  }
}
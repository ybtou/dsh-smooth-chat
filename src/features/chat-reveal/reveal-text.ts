import type { RevealSnapshot, RevealTextEntry } from './reveal-params'

/** `b` sits after `a` in document order. */
const FOLLOWS = Node.DOCUMENT_POSITION_FOLLOWING

/** The first text entry ending after an offset; empty text nodes hold no range. */
export function revealEntryAt(entries: readonly RevealTextEntry[], offset: number) {
  let low = 0
  let high = entries.length
  while (low < high) {
    const middle = (low + high) >>> 1
    const entry = entries[middle]!
    if (entry.start + entry.data.length <= offset) low = middle + 1
    else high = middle
  }
  return low
}

/** Read only the entries intersecting this text interval. */
export function revealTextSlice(entries: readonly RevealTextEntry[], from: number, to: number) {
  let text = ''
  for (let index = revealEntryAt(entries, from); index < entries.length; index += 1) {
    const entry = entries[index]!
    if (entry.start >= to) break
    text += entry.data.slice(Math.max(from, entry.start) - entry.start, Math.min(to, entry.start + entry.data.length) - entry.start)
  }
  return text
}

/**
 * Reuse the text index for this batch when everything it did sits at or past
 * the index's end; the caller falls back to a full walk when it returns null.
 *
 * Two shapes carry almost every streaming batch, and both are cheap to check:
 *
 * - the tail text node grew (the host writes into the last paragraph);
 * - blocks were inserted past the tail (the markdown layer closes the block it
 *   was writing and opens the next one — the shape of a heading, a list item or
 *   a table row, which is why summaries stream worse than plain prose).
 *
 * Re-walking the container for those would index the whole message on every
 * such batch: the one cost here that grows with how much text is already on
 * screen, while the host itself only re-renders the block still being written
 * (its StreamingRenderer freezes every completed block).
 *
 * The extension is only safe under conditions that are checkable, and it gives
 * up — the caller rebuilds — otherwise:
 *
 * - nothing was removed, so every indexed node is still in the tree;
 * - at most one text node changed, and it is the indexed tail, whose data only
 *   grew (its start, and so every earlier offset, still holds);
 * - every inserted node comes after that tail, so no recorded offset moves.
 *
 * @param previous - the index this container had.
 * @param records - the mutations this batch made inside it.
 * @returns the extended snapshot, or null when the index has to be rebuilt.
 */
export function extendRevealSnapshot(previous: RevealSnapshot | undefined, records: readonly MutationRecord[] | undefined): RevealSnapshot | null {
  if (previous === undefined || records === undefined || records.length === 0) return null
  const entries = previous.entries
  const tail = entries[entries.length - 1]
  if (tail === undefined) return null
  const added: Node[] = []
  for (const record of records) {
    if (record.type === 'characterData') {
      // Another node's text changed: its offset and the ones after it are unknown.
      if (record.target !== tail.node) return null
      continue
    }
    if (record.type !== 'childList' || record.removedNodes.length > 0) return null
    for (const node of record.addedNodes) added.push(node)
  }
  const data = tail.node.data
  if (!data.startsWith(tail.data)) return null
  if (added.length === 0) {
    // The tail grew and nothing was inserted: every earlier offset still holds.
    if (data === tail.data) return null
    entries[entries.length - 1] = { node: tail.node, start: tail.start, data }
    return { length: tail.start + data.length, entries }
  }
  if (!tail.node.isConnected) return null
  for (const node of added) {
    if (!node.isConnected) return null
    if ((tail.node.compareDocumentPosition(node) & FOLLOWS) === 0) return null
  }
  // An inserted subtree can carry a second insertion of its own; the outer one
  // already covers it, and walking both would index that text twice.
  const roots = added.filter(node => !added.some(other => other !== node && other.contains(node)))
  roots.sort((left, right) => ((left.compareDocumentPosition(right) & FOLLOWS) !== 0 ? -1 : 1))
  let length = tail.start + data.length
  entries[entries.length - 1] = { node: tail.node, start: tail.start, data }
  for (const root of roots) {
    if (root.nodeType === Node.TEXT_NODE) {
      const text = root as Text
      entries.push({ node: text, start: length, data: text.data })
      length += text.data.length
      continue
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const text = node as Text
      entries.push({ node: text, start: length, data: text.data })
      length += text.data.length
    }
  }
  return { length, entries }
}

import type { RevealSnapshot, RevealTextEntry } from '../reveal-params'

/** The characters two strings share at their front; a streamed append is the native test. */
function commonHead(left: string, right: string) {
  if (left.length <= right.length && right.startsWith(left)) return left.length
  if (right.length <= left.length && left.startsWith(right)) return right.length
  const limit = Math.min(left.length, right.length)
  let shared = 0
  while (shared < limit && left.charCodeAt(shared) === right.charCodeAt(shared)) shared += 1
  return shared
}

/** The characters two strings share at their end, for a batch that closed a marker rather than appended. */
function commonTail(left: string, right: string) {
  if (left.length <= right.length && right.endsWith(left)) return left.length
  if (right.length <= left.length && left.endsWith(right)) return right.length
  const limit = Math.min(left.length, right.length)
  let shared = 0
  while (shared < limit && left.charCodeAt(left.length - 1 - shared) === right.charCodeAt(right.length - 1 - shared)) shared += 1
  return shared
}

/**
 * How many leading characters the batch left untouched.
 *
 * A node that kept its place and its text carries unchanged characters without
 * being read. A node the host REPLACED is compared by its characters: the host
 * rewrites the block it is still writing (one childList record, one node out,
 * one node in), and stopping at the first replaced node made the whole tail of
 * the answer look rewritten — which the diff budget then dropped, so an answer
 * written this way never faded at all.
 */
export function commonPrefix(previous: RevealSnapshot | undefined, entries: readonly RevealTextEntry[]) {
  if (previous === undefined) return 0
  const before = previous.entries
  const limit = Math.min(before.length, entries.length)
  let prefix = 0
  for (let index = 0; index < limit; index += 1) {
    const kept = before[index]
    const next = entries[index]
    if (kept === undefined || next === undefined) break
    if (kept.data === next.data) {
      prefix = next.start + next.data.length
      continue
    }
    return next.start + commonHead(kept.data, next.data)
  }
  return prefix
}

/**
 * How many trailing characters the batch left untouched. The suffix never
 * reaches into the prefix, exactly as a character-by-character walk stops
 * short of it.
 */
export function commonSuffix(previous: RevealSnapshot | undefined, entries: readonly RevealTextEntry[], prefix: number) {
  if (previous === undefined) return 0
  const before = previous.entries
  const overlap = Math.min(previous.length, entries.length === 0 ? 0 : entries[entries.length - 1]!.start + entries[entries.length - 1]!.data.length) - prefix
  let suffix = 0
  const limit = Math.min(before.length, entries.length)
  for (let back = 1; back <= limit; back += 1) {
    const kept = before[before.length - back]
    const next = entries[entries.length - back]
    if (kept === undefined || next === undefined) break
    if (kept.node !== next.node) break
    const room = overlap - suffix
    if (room <= 0) break
    if (kept.data === next.data) {
      suffix += Math.min(next.data.length, room)
      continue
    }
    suffix += Math.min(commonTail(kept.data, next.data), room)
    break
  }
  return suffix
}

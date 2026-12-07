/**
 * Replace the component one keyed slot cell dispatches, and put it back on demand.
 *
 * The host renders whatever stands in the cell now, so writing over it takes that
 * row without re-declaring the slot, its children or its inject: the host's own
 * registration keeps answering everything else. The React factory lives in the
 * installer; this half only moves references, so it is testable without a page.
 */

/** One entry a slot registry holds, as far as replacing a component reads it. */
export interface SlotEntry {
  component: unknown
  options?: { key?: string } | undefined
}

/** The part of a slot registry this needs. */
export interface SlotsLike<Entry extends SlotEntry> {
  entries(name: string): readonly Entry[]
  /** Told when the slot's entries changed; a host without it patches once. */
  subscribe?(name: string, notify: () => void): () => void
}

/**
 * Wrap every entry of `key` in `slot`, now and after each change the slot reports.
 *
 * @param slot - the slot registry.
 * @param name - the slot to read, e.g. `conversation.chat.node`.
 * @param key - the cell to wrap, e.g. `assistant-step`.
 * @param wrap - builds the replacement for one entry's component.
 * @returns the restore: every wrapped entry gets back the component it had, and a
 *     cell whose occupant changed since is left as its new owner left it.
 */
export function wrapSlotKey<Entry extends SlotEntry>(
  slot: SlotsLike<Entry>,
  name: string,
  key: string,
  wrap: (original: Entry['component']) => Entry['component'],
): () => void {
  /** Entries this call wrapped, with the component that takes each one back. */
  const patched = new Map<Entry, { original: Entry['component'], wrapped: Entry['component'] }>()

  /** Wrap the cells of `key` this call has not wrapped yet. */
  const patch = () => {
    for (const entry of slot.entries(name)) {
      if (entry.options?.key !== key || patched.has(entry)) continue
      const original = entry.component
      const wrapped = wrap(original)
      entry.component = wrapped
      patched.set(entry, { original, wrapped })
    }
  }

  patch()
  // A flow that registers its rows after this install is still taken, on the
  // same rule as the entries that were already there.
  const off = slot.subscribe?.(name, patch)

  return () => {
    off?.()
    for (const [entry, { original, wrapped }] of patched) {
      if (entry.component === wrapped) entry.component = original
    }
    patched.clear()
  }
}

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wrapSlotKey } from '../src/features/chat-table-tail/slot-patch.ts'
import type { SlotEntry } from '../src/features/chat-table-tail/slot-patch.ts'

/** A registry holding the entries a test wrote, and the notifier it keeps. */
function registry(entries: SlotEntry[]) {
  const notifiers = new Set<() => void>()
  return {
    entries: () => entries,
    subscribe: (_name: string, notify: () => void) => {
      notifiers.add(notify)
      return () => { notifiers.delete(notify) }
    },
    /** Tell every listener the slot changed, as the host does after a registration. */
    changed: () => { for (const notify of [...notifiers]) notify() },
  }
}

test('the assistant step is replaced and every other cell is left alone', () => {
  const step: SlotEntry = { component: 'host-step', options: { key: 'assistant-step' } }
  const user: SlotEntry = { component: 'host-user', options: { key: 'user' } }
  const registryOf = registry([step, user])
  wrapSlotKey(registryOf, 'node', 'assistant-step', () => 'wrapped')
  assert.equal(step.component, 'wrapped')
  assert.equal(user.component, 'host-user')
})

test('restoring puts back the exact component the host had', () => {
  const step: SlotEntry = { component: 'host-step', options: { key: 'assistant-step' } }
  const restore = wrapSlotKey(registry(  [step]), 'node', 'assistant-step', () => 'wrapped')
  restore()
  assert.equal(step.component, 'host-step')
})

test('wrapping asks the factory for the occupant each time it moves', () => {
  const first: SlotEntry = { component: 'a', options: { key: 'assistant-step' } }
  const seen: unknown[] = []
  wrapSlotKey(registry([first]), 'node', 'assistant-step', (original) => {
    seen.push(original)
    return 'wrapped'
  })
  assert.deepEqual(seen, ['a'])
})

test('a cell registered after the install is wrapped when the slot speaks', () => {
  const entries: SlotEntry[] = []
  const registryOf = registry(entries)
  wrapSlotKey(registryOf, 'node', 'assistant-step', () => 'wrapped')
  const late: SlotEntry = { component: 'late-host', options: { key: 'assistant-step' } }
  entries.push(late)
  registryOf.changed()
  assert.equal(late.component, 'wrapped')
})

test('a cell is wrapped once, however often the slot speaks', () => {
  const step: SlotEntry = { component: 'host', options: { key: 'assistant-step' } }
  let calls = 0
  const registryOf = registry([step])
  wrapSlotKey(registryOf, 'node', 'assistant-step', () => { calls += 1; return 'wrapped' })
  registryOf.changed()
  registryOf.changed()
  assert.equal(calls, 1)
  assert.equal(step.component, 'wrapped')
})

test('restore leaves a cell whose occupant someone else replaced', () => {
  const step: SlotEntry = { component: 'host', options: { key: 'assistant-step' } }
  const restore = wrapSlotKey(registry([step]), 'node', 'assistant-step', () => 'wrapped')
  step.component = 'someone-else'
  restore()
  assert.equal(step.component, 'someone-else')
})

test('restore stops listening, so a late registration is not wrapped', () => {
  const entries: SlotEntry[] = []
  const registryOf = registry(entries)
  const restore = wrapSlotKey(registryOf, 'node', 'assistant-step', () => 'wrapped')
  restore()
  const late: SlotEntry = { component: 'late', options: { key: 'assistant-step' } }
  entries.push(late)
  registryOf.changed()
  assert.equal(late.component, 'late')
})

test('a registry that publishes no signal still wraps what stands there', () => {
  const step: SlotEntry = { component: 'host', options: { key: 'assistant-step' } }
  const restore = wrapSlotKey({ entries: () => [step] }, 'node', 'assistant-step', () => 'wrapped')
  assert.equal(step.component, 'wrapped')
  restore()
  assert.equal(step.component, 'host')
})

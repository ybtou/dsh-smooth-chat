import assert from 'node:assert/strict'
import test from 'node:test'
import { levelOneSections } from '../src/features/model-seat/level-one.ts'
import { byModelId, modelComparator } from '../src/features/model-seat/model-order.ts'
import { releaseTag } from '../src/features/model-seat/release-tag.ts'
import { thirdPartyHoldsSeat } from '../src/features/model-seat/seat-ledger.ts'
import type { HostModelGroup } from '../src/contracts/slots.ts'

const group = (id: string, models: string[]): HostModelGroup => ({
  id,
  name: id,
  models: models.map(name => ({ id: name, name })),
})

test('the API-key route leads the first level while it has models', () => {
  const sections = levelOneSections([group('acme', ['a']), group('deepseek-official', ['b'])], ['acme'])
  assert.deepEqual(sections.map(s => s.id), ['deepseek-official', 'acme'])
})

test('the account route leads when the key route is empty', () => {
  const sections = levelOneSections([group('deepseek-official', []), group('deepseek-account', ['a'])], [])
  assert.deepEqual(sections.map(s => s.id), ['deepseek-account'])
})

test('a catalog with neither lead falls back to every provider that has models', () => {
  const sections = levelOneSections([group('acme', ['a']), group('zeta', []), group('beta', ['b'])], [])
  assert.deepEqual(sections.map(s => s.id), ['acme', 'beta'])
})

test('a provider the reader did not choose is left out, and an empty one always is', () => {
  const sections = levelOneSections([group('deepseek-official', ['a']), group('acme', ['b']), group('zeta', ['c'])], ['acme'])
  assert.deepEqual(sections.map(s => s.id), ['deepseek-official', 'acme'])
})

test('unbranded models sort by id, in code-unit order', () => {
  assert.ok(byModelId({ id: 'a', name: 'A' }, { id: 'b', name: 'B' }) < 0)
  assert.ok(byModelId({ id: 'b', name: 'B' }, { id: 'a', name: 'A' }) > 0)
  assert.equal(byModelId({ id: 'a', name: 'A' }, { id: 'a', name: 'A' }), 0)
})

test('vendors lead the unbranded rows, and models of one vendor keep the catalog order', () => {
  const brand = (id: unknown) => (String(id).startsWith('g') ? 'google' : String(id).startsWith('o') ? 'openai' : null)
  const rows = [{ id: 'x1', name: 'X' }, { id: 'g2', name: 'G2' }, { id: 'o1', name: 'O1' }, { id: 'g1', name: 'G1' }]
  const sorted = [...rows].sort(modelComparator(brand))
  // google before openai (brand id order), each keeping its own order, unbranded last by id.
  assert.deepEqual(sorted.map(row => row.id), ['g2', 'g1', 'o1', 'x1'])
})

test('the release tag marks one model on the two DeepSeek routes only', () => {
  assert.equal(releaseTag('deepseek-official', { id: 'deepseek-flash', name: 'Flash' }), '1017')
  assert.equal(releaseTag('deepseek-account', { id: 'deepseek-flash', name: 'Flash' }), '1017')
  assert.equal(releaseTag('acme', { id: 'deepseek-flash', name: 'Flash' }), null)
  // The tag follows the id, so a renamed model keeps it.
  assert.equal(releaseTag('deepseek-official', { id: 'deepseek-flash', name: 'DeepSeek Flash' }), '1017')
  assert.equal(releaseTag('deepseek-official', { id: 'deepseek-pro', name: 'Pro' }), null)
})

test('a seat won by another priority is yielded; an empty or absent registry is not', () => {
  const slots = (winners: { options: { priority?: number } }[]) => ({ entriesOfSlot: () => winners }) as never
  assert.equal(thirdPartyHoldsSeat(slots([{ options: { priority: -1 } }])), true)
  assert.equal(thirdPartyHoldsSeat(slots([{ options: {} }])), false)
  assert.equal(thirdPartyHoldsSeat(slots([{ options: { priority: 0 } }])), false)
  assert.equal(thirdPartyHoldsSeat(slots([])), false)
  assert.equal(thirdPartyHoldsSeat(null), false)
})

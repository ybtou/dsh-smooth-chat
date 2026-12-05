import assert from 'node:assert/strict'
import test from 'node:test'
import { effortSteps, effortTint, isRankedEffort, orderEffortIds } from '../src/features/model-seat/ladder.ts'

test('the strength table ranks the levels the adapters send, and only those', () => {
  assert.equal(isRankedEffort('xhigh'), true)
  assert.equal(isRankedEffort('light'), true)
  // An id the table never heard of is not ranked, and a prototype key is not a level.
  assert.equal(isRankedEffort('turbo'), false)
  assert.equal(isRankedEffort('constructor'), false)
})

test('an adapter that sends its levels out of order gets them back in strength order', () => {
  // Qoder sends xhigh, high, low, max, medium; the ladder must not invert.
  assert.deepEqual(orderEffortIds(['xhigh', 'high', 'low', 'max', 'medium']), ['low', 'medium', 'high', 'xhigh', 'max'])
  // Raccoon and MiniMax send high, none.
  assert.deepEqual(orderEffortIds(['high', 'none']), ['none', 'high'])
})

test('a level the table cannot rank keeps the place the adapter gave it', () => {
  assert.deepEqual(orderEffortIds(['turbo', 'low', 'high']), ['turbo', 'low', 'high'])
})

test('the model own default leads the ladder only when the adapter names none', () => {
  const declared = [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }]
  const led = effortSteps({ reasoning: { efforts: declared }, effective: undefined }, 'Default')
  assert.deepEqual(led.steps.map(step => step.id), [undefined, 'low', 'high'])
  assert.equal(led.steps[0].name, 'Default')
  const named = effortSteps({ reasoning: { defaultEffort: 'low', efforts: declared }, effective: 'low' }, 'Default')
  assert.deepEqual(named.steps.map(step => step.id), ['low', 'high'])
  assert.equal(named.index, 0)
})

test('a level the catalog names that the ladder does not hold rests at the first rung', () => {
  const steps = effortSteps({ reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] }, effective: 'ultra' }, 'Default')
  assert.equal(steps.index, 0)
})

test('the tint rests for the default and the switch-off level, and climbs for the rest', () => {
  const steps = [{ id: undefined, name: 'Default' }, { id: 'none', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'max', name: 'Max' }]
  assert.equal(effortTint(steps, 0), null)
  assert.equal(effortTint(steps, 1), null)
  assert.equal(effortTint(steps, 2), 2 / 3)
  assert.equal(effortTint(steps, 3), 1)
  // A single rung has nowhere to climb to.
  assert.equal(effortTint([{ id: 'high', name: 'High' }], 0), 1)
  assert.equal(effortTint(steps, -1), null)
})

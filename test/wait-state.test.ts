import assert from 'node:assert/strict'
import { test } from 'node:test'
import { overtimeMargin, openTurn, waitStart, WAIT_OVERTIME_MS } from '../src/features/chat-wait/wait-state.ts'
import type { HostChatSnapshot, HostTurn } from '../src/contracts/services.ts'

const step = (blocks: unknown[]) => ({ data: new Map([['assistant-step', { blocks }]]) })
const turn = (number: number, status: string, steps: unknown[] = [], start?: number): HostTurn =>
  ({ turn: number, status, steps: steps as HostTurn['steps'], ...(start === undefined ? {} : { start: { time: start } }) })
const snapshot = (turns: HostTurn[]): HostChatSnapshot => ({ timeline: { turns: new Map(turns.map(item => [item.turn, item])) } })

test('the margin is the floor until the session has a first-token average', () => {
  assert.equal(overtimeMargin(null), WAIT_OVERTIME_MS)
  assert.equal(overtimeMargin({ getSnapshot: () => null, ttftMs: 0, ttftSteps: 0 }), WAIT_OVERTIME_MS)
  // A slow model stretches the margin past the floor: twice its average.
  assert.equal(overtimeMargin({ getSnapshot: () => null, ttftMs: 30_000, ttftSteps: 2 }), 30_000)
  // A fast one never goes under it.
  assert.equal(overtimeMargin({ getSnapshot: () => null, ttftMs: 200, ttftSteps: 2 }), WAIT_OVERTIME_MS)
})

test('the newest open turn is the one the row speaks for', () => {
  assert.equal(openTurn(snapshot([])), undefined)
  assert.equal(openTurn(snapshot([turn(1, 'done'), turn(2, 'done')])), undefined)
  assert.equal(openTurn(snapshot([turn(1, 'open'), turn(2, 'done'), turn(3, 'open')]))?.turn, 3)
})

test('a wait counts from the turn start until the model has written something', () => {
  assert.equal(waitStart(turn(1, 'open', [], 5_000), 9_000), 5_000)
  // One written block and the wait is the pass's own clock.
  assert.equal(waitStart(turn(1, 'open', [step([{ kind: 'reasoning' }])], 5_000), 9_000), 9_000)
})

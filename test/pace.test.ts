import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextRevealLength, revealPrefix, safeCut, textLength } from '../src/features/chat-tempo/pace.ts'

test('a step is proportional to what is left, so latency never accumulates', () => {
  // A 60 Hz frame is 16.7ms of a 100ms catch-up, so 400 characters move 67.
  const first = nextRevealLength(0, 400)
  assert.equal(first, 67)
  // The step is a fraction of what is left, so the reserve drains on its own
  // curve: six frames cover most of it, and the rest cannot linger past 40.
  const FRAME = 1000 / 60
  let shown = 0
  for (let frame = 0; frame < 6; frame += 1) shown = nextRevealLength(shown, 400, FRAME)
  assert.ok(shown >= 240, `six frames showed ${shown} of 400`)
  let frames = 6
  while (shown < 400 && frames < 400) {
    shown = nextRevealLength(shown, 400, FRAME)
    frames += 1
  }
  assert.ok(frames <= 40, `400 characters took ${frames} frames to finish`)
})

test('a stalled frame does not dump the reserve', () => {
  const slow = nextRevealLength(0, 10_000, 200)
  assert.ok(slow <= 3200, `a 200ms frame showed ${slow} of 10000`)
  assert.ok(slow > nextRevealLength(0, 10_000, 16), 'a longer frame must still move further')
})

test('the length never passes the target or falls behind what is shown', () => {
  assert.equal(nextRevealLength(10, 10), 10)
  assert.equal(nextRevealLength(12, 10), 10)
  assert.equal(nextRevealLength(0, 1), 1)
  assert.ok(nextRevealLength(99, 100) <= 100)
})

test('one character at a time is always shown, however small the step', () => {
  assert.equal(nextRevealLength(0, 2, 1), 1)
})

test('a length never lands inside a surrogate pair', () => {
  const text = 'a😀b'
  assert.equal(text.length, 4)
  assert.equal(safeCut(text, 2), 1)
  assert.equal(safeCut(text, 3), 3)
  assert.equal(safeCut(text, 0), 0)
  assert.equal(safeCut(text, 99), 4)
})

test('only text blocks carry the length', () => {
  const blocks = [
    { kind: 'reasoning', text: '想一想' },
    { kind: 'tool-call', callId: 'c1' },
    { kind: 'text', text: '答案' },
  ]
  assert.equal(textLength(blocks), 5)
  assert.equal(textLength([]), 0)
})

test('a revealed prefix leaves the blocks alone when every character fits', () => {
  const blocks = [{ kind: 'text', text: '答案' }]
  assert.equal(revealPrefix(blocks, 2), blocks)
  assert.equal(revealPrefix(blocks, 99), blocks)
})

test('a revealed prefix cuts the block it reaches and drops the rest', () => {
  const blocks = [
    { kind: 'reasoning', text: '想' },
    { kind: 'text', text: '答案是' },
    { kind: 'text', text: '第二段' },
  ]
  assert.deepEqual(revealPrefix(blocks, 3), [
    { kind: 'reasoning', text: '想' },
    { kind: 'text', text: '答案' },
  ])
})

test('a prefix never splits a surrogate pair', () => {
  assert.deepEqual(revealPrefix([{ kind: 'text', text: 'a😀b' }], 2), [{ kind: 'text', text: 'a' }])
})

test('a block with no text is kept, so a call does not vanish from the row', () => {
  assert.deepEqual(revealPrefix([{ kind: 'tool-call', callId: 'c1' }], 0), [{ kind: 'tool-call', callId: 'c1' }])
})

test('a stretch of slow frames never dumps the reserve in one step', () => {
  // A host laying out a table spends several frames well over 34ms each, and the
  // pacing used to hand the whole reserve over after three of them: the answer
  // paused and then landed in one frame. Every step is clamped to MAX_FRAME_MS of
  // what is left, so a slow stretch drains geometrically instead — and still
  // finishes.
  const SLOW_FRAME = 120
  const target = 1500
  const mostOneStepMayShow = Math.ceil(target * 0.32) + 1
  let shown = 0
  let previous = 0
  let worst = 0
  let frames = 0
  while (shown < target && frames < 60) {
    shown = nextRevealLength(shown, target, SLOW_FRAME)
    worst = Math.max(worst, shown - previous)
    previous = shown
    frames += 1
  }
  assert.ok(worst <= mostOneStepMayShow, `one slow frame showed ${worst} of ${target}`)
  assert.equal(shown, target, `the reserve stopped at ${shown} of ${target} after ${frames} frames`)
  assert.ok(frames > 3, `the reserve finished in ${frames} frames, which is the dump this guards`)
})

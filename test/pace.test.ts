import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextRevealLength, revealPrefix, safeCut, textLength } from '../src/features/chat-tempo/pace.ts'

test('a burst is handed over at an even pace, so a short answer is a sweep', () => {
  // The pace is one character every 4ms, so a 60Hz frame moves five or six:
  // the first frames of a 120-character burst must not carry more than that.
  const FRAME = 1000 / 60
  let shown = 0
  const first = []
  for (let frame = 0; frame < 10; frame += 1) {
    const next = nextRevealLength(shown, 120, FRAME)
    first.push(next - shown)
    shown = next
  }
  assert.ok(Math.max(...first) <= 6, `the first ten frames moved ${first.join(', ')}`)
  // Half of the answer is on the screen after a third of the drain, not after
  // three frames: a proportional step put it there in 50ms.
  let half = 0
  let frames = 0
  while (half < 60 && frames < 200) {
    half = nextRevealLength(half, 120, FRAME)
    frames += 1
  }
  assert.ok(frames >= 10, `half of 120 characters took ${frames} frames`)
})

test('a wall is still drained, and no frame is slower than the sweep pace', () => {
  const FRAME = 1000 / 60
  for (const size of [120, 400, 2000, 10_000]) {
    let shown = 0
    let frames = 0
    let slowest = Infinity
    while (shown < size && frames < 4000) {
      const next = nextRevealLength(shown, size, FRAME)
      // The closing frame is clipped by the target and says nothing about the pace.
      if (shown + 6 < size) slowest = Math.min(slowest, next - shown)
      shown = next
      frames += 1
    }
    assert.ok(slowest >= 5, `${size} characters: a frame moved ${slowest}`)
    // The budget is 400ms; past it the pace rises with the reserve, so the
    // longest wall measured still drains in about two seconds.
    assert.ok(frames * FRAME <= 2500, `${size} characters took ${(frames * FRAME).toFixed(0)}ms`)
  }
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
  // what is left, so a slow stretch drains in bounds instead — and still finishes.
  const SLOW_FRAME = 120
  const target = 1500
  const mostOneStepMayShow = Math.ceil(target * 0.08) + 1
  let shown = 0
  let previous = 0
  let worst = 0
  let frames = 0
  while (shown < target && frames < 120) {
    shown = nextRevealLength(shown, target, SLOW_FRAME)
    worst = Math.max(worst, shown - previous)
    previous = shown
    frames += 1
  }
  assert.ok(worst <= mostOneStepMayShow, `one slow frame showed ${worst} of ${target}`)
  assert.equal(shown, target, `the reserve stopped at ${shown} of ${target} after ${frames} frames`)
  assert.ok(frames > 3, `the reserve finished in ${frames} frames, which is the dump this guards`)
})

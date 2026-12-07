import assert from 'node:assert/strict'
import { test } from 'node:test'
import { completeRunningBlocks, completeTableTail } from '../src/features/chat-table-tail/table-tail.ts'

test('a lone header row gets the delimiter row it is still waiting for', () => {
  assert.equal(completeTableTail('| 项 | 值 |'), '| 项 | 值 |\n|---|---|')
  assert.equal(completeTableTail('总结如下：\n\n| 项 | 值 |'), '总结如下：\n\n| 项 | 值 |\n|---|---|')
})

test('the delimiter row matches the header it completes', () => {
  assert.equal(completeTableTail('| a |'), '| a |\n|---|')
  assert.equal(completeTableTail('| a | b | c | d |'), '| a | b | c | d |\n|---|---|---|---|')
})

test('a half-typed delimiter row is completed, not appended under', () => {
  // Measured against remark-gfm: `| a | b |\n|` alone is a paragraph, so the
  // batch carrying a partial row would drop the table for one frame.
  assert.equal(completeTableTail('| a | b |\n|'), '| a | b |\n|---|---|')
  assert.equal(completeTableTail('| a | b |\n|---'), '| a | b |\n|---|---|')
  assert.equal(completeTableTail('| a | b |\n|---|'), '| a | b |\n|---|---|')
})

test('a delimiter row that is already right is left alone', () => {
  assert.equal(completeTableTail('| a | b |\n|---|---|'), '| a | b |\n|---|---|')
  assert.equal(completeTableTail('| a | b |\n|---|---|\n| 1 | 2 |'), '| a | b |\n|---|---|\n| 1 | 2 |')
})

test('only the last block is a candidate, so a finished table never moves', () => {
  assert.equal(completeTableTail('| a | b |\n|---|---|\n| 1 | 2 |\n\n段落'), '| a | b |\n|---|---|\n| 1 | 2 |\n\n段落')
  assert.equal(completeTableTail('| a | b |\n|---|---|\n\n| c | d |'), '| a | b |\n|---|---|\n\n| c | d |\n|---|---|')
})

test('a paragraph is never mistaken for a header row', () => {
  assert.equal(completeTableTail(''), '')
  assert.equal(completeTableTail('这一行以竖线结尾 |'), '这一行以竖线结尾 |')
  assert.equal(completeTableTail('| 没有收尾的竖线'), '| 没有收尾的竖线')
  assert.equal(completeTableTail('| a | b |\n| c | d |'), '| a | b |\n| c | d |')

})

test('a settled step is never completed, so a real one-row text stays text', () => {
  const blocks = [{ kind: 'text', text: '| a | b |' }]
  assert.equal(completeRunningBlocks(blocks, 'done'), blocks)
  assert.deepEqual(completeRunningBlocks(blocks, 'running'), [{ kind: 'text', text: '| a | b |\n|---|---|' }])
})

test('a running step keeps its identity when no block needed completing', () => {
  const blocks = [
    { kind: 'reasoning', text: '**想' },
    { kind: 'text', text: '答案已经写完。' },
    { kind: 'tool-call', callId: 'c1' },
  ]
  assert.equal(completeRunningBlocks(blocks, 'running'), blocks)
})

test('only the text block that changed is replaced', () => {
  const reasoning = { kind: 'reasoning', text: '**想' }
  const call = { kind: 'tool-call', callId: 'c1' }
  const blocks = [reasoning, { kind: 'text', text: '| a | b |' }, call]
  const next = completeRunningBlocks(blocks, 'running')
  assert.notEqual(next, blocks)
  assert.equal(next[0], reasoning)
  assert.equal(next[2], call)
  assert.deepEqual(next[1], { kind: 'text', text: '| a | b |\n|---|---|' })
})

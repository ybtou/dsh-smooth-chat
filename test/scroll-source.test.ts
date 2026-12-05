import assert from 'node:assert/strict'
import test from 'node:test'
import { FOLLOWING_SOURCES, SCROLL_SOURCE_RANK, type ScrollSource } from '../src/engine/scroll/source.ts'

const SOURCES = Object.keys(SCROLL_SOURCE_RANK) as ScrollSource[]

test('every source has a rank, and no two share one', () => {
  assert.equal(SOURCES.length, 6)
  assert.equal(new Set(SOURCES.map((source) => SCROLL_SOURCE_RANK[source])).size, 6)
})

test('the ranks keep the order the owner documents', () => {
  // jump > fold > reader > composer > follow > process. A source that climbs
  // over another silently wins writes it should have lost: the reader's own
  // position would stop holding under a stream, and a fold would stop landing.
  const order: ScrollSource[] = ['jump', 'fold', 'reader', 'composer', 'follow', 'process']
  for (let index = 1; index < order.length; index += 1) {
    const higher = SCROLL_SOURCE_RANK[order[index - 1]!]
    const lower = SCROLL_SOURCE_RANK[order[index]!]
    assert.ok(higher > lower, order[index - 1] + ' must outrank ' + order[index])
  }
})

test('the sources a reader holding the container stops are exactly the tail followers', () => {
  // These only follow the end; a reader holding the container refuses them. The
  // reader's own position and a fold are not refused, which is why they are out.
  assert.deepEqual([...FOLLOWING_SOURCES].sort(), ['composer', 'follow', 'process'])
  const lowest = [...SOURCES].sort((left, right) => SCROLL_SOURCE_RANK[left] - SCROLL_SOURCE_RANK[right]).slice(0, 3)
  assert.deepEqual(lowest.sort(), [...FOLLOWING_SOURCES].sort())
})

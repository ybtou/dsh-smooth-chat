import { type CaretBox, type CaretReading, type CaretSpot, CARET_PROBE_PROPERTIES } from './params'
import { takeEmptyLineSpot } from './probe'

/**
 * The rich road: the composer's contenteditable input has a real collapsed
 * Range, so its own rect is the caret. Chromium answers 0x0 at a line break and
 * at the start of a line that holds a break, which is why the break itself is
 * measured here.
 */

/** Where a child stands among its parent's children, or -1 when it is not one. */
function caretChildIndex(parent: Node, child: Node) {
  let index = 0
  for (let node = parent.firstChild; node !== null; node = node.nextSibling) {
    if (node === child) return index
    index += 1
  }
  return -1
}

/**
 * Find the line break beside the caret, and whether the caret stands before it.
 *
 * @returns null when the nearest thing is not a break: a paragraph's own rect is
 *     not one line tall, so measuring it would draw the wrong height.
 */
function caretNearestBreak(range: Range) {
  const container = range.startContainer
  const offset = range.startOffset
  if (container instanceof HTMLBRElement) return { lineBreak: container, before: offset === 0 }
  if (container instanceof Text) {
    const parent = container.parentNode
    if (parent === null) return null
    const index = caretChildIndex(parent, container)
    if (index < 0) return null
    if (offset === container.data.length) {
      const next = parent.childNodes[index + 1]
      if (next instanceof HTMLBRElement) return { lineBreak: next, before: true }
    }
    if (offset === 0) {
      const previous = parent.childNodes[index - 1]
      if (previous instanceof HTMLBRElement) return { lineBreak: previous, before: false }
    }
    return null
  }
  const next = container.childNodes[offset]
  if (next instanceof HTMLBRElement) return { lineBreak: next, before: true }
  const previous = container.childNodes[offset - 1]
  if (previous instanceof HTMLBRElement) return { lineBreak: previous, before: false }
  return null
}

/**
 * What the empty-line probe said for each set of copied styles. The probe is
 * built from those styles alone, so every input copying the same ones shares
 * the reading: a session switch hands the caret a new composer node, and a
 * probe built for it again would force two style passes over the transcript the
 * switch has just mounted.
 */
const emptyLineSpots = new Map<string, CaretSpot | null>()

/** Drop every empty-line reading; a loaded face changes the line's height. */
export function forgetEmptyLineSpots() {
  emptyLineSpots.clear()
}

/** Measure an empty input's first line through a hidden break probe. */
function caretEmptyLineBox(input: Element, probeHome: Element | null): CaretBox | null {
  if (probeHome === null) return null
  const style = getComputedStyle(input)
  const copied = CARET_PROBE_PROPERTIES.map(name => style.getPropertyValue(name))
  const key = copied.join('\u0000')
  let spot = emptyLineSpots.get(key)
  if (spot === undefined) {
    spot = takeEmptyLineSpot(copied, probeHome)
    emptyLineSpots.set(key, spot)
  }
  if (spot === null) return null
  const inputRect = input.getBoundingClientRect()
  return { left: inputRect.left + spot.dx, top: inputRect.top + spot.dy, height: spot.height }
}

/** Measure the rich surface's collapsed selection, or return null for the native caret. */
export function caretMeasureRich(input: Element, range: Range, probeHome: Element | null): CaretReading | null {
  const rect = range.getBoundingClientRect()
  if (rect.height > 0) return { box: { left: rect.left, top: rect.top, height: rect.height }, field: null }
  const anchor = caretNearestBreak(range)
  if (anchor === null) {
    // No break anywhere in the input: there is nothing to measure, but the
    // caret sits at the start of the content box's first line. Anything else in
    // there is a shape this does not guess at.
    if (input.firstChild !== null) return null
    const box = caretEmptyLineBox(input, probeHome)
    return box === null ? null : { box, field: null }
  }
  const breakRect = anchor.lineBreak.getBoundingClientRect()
  if (anchor.before) return { box: { left: breakRect.left, top: breakRect.top, height: breakRect.height }, field: null }
  // After a break comes the next line's start: back to the block's content left
  // edge, one line down.
  const block = anchor.lineBreak.parentElement
  if (block === null) return null
  const lineHeight = Number.parseFloat(getComputedStyle(block).lineHeight)
  return {
    box: {
      left: block.getBoundingClientRect().left,
      top: breakRect.top + (Number.isFinite(lineHeight) ? lineHeight : breakRect.height),
      height: breakRect.height,
    },
    field: null,
  }
}

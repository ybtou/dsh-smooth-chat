import { CARET_MIRRORED_PROPERTIES, CARET_PROBE_PROPERTIES, type CaretSpot } from './params'

/**
 * The two hidden probes the plain road and the empty rich line are measured
 * through. Each is built, read and removed inside one call, inside the home
 * element the caller owns; neither ever touches a host container.
 */

/**
 * Measure an empty line through a break probe: the break's own box is one line
 * tall where a paragraph's is not, and the differences to the probe's box are
 * the distance from the padding box's start to the text box's start.
 */
export function takeEmptyLineSpot(copied: readonly string[], probeHome: Element): CaretSpot | null {
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none'
  probe.style.whiteSpace = 'pre-wrap'
  for (const [index, name] of CARET_PROBE_PROPERTIES.entries()) probe.style.setProperty(name, copied[index] ?? '')
  probe.appendChild(document.createElement('br'))
  probeHome.appendChild(probe)
  const probeRect = probe.getBoundingClientRect()
  const lineBreak = probe.firstElementChild
  const breakRect = lineBreak === null ? null : lineBreak.getBoundingClientRect()
  probe.remove()
  if (breakRect === null) return null
  return { dx: breakRect.left - probeRect.left, dy: breakRect.top - probeRect.top, height: breakRect.height }
}

/** What a mirror reading needs to know about the field it stands for. */
export interface MirrorRequest {
  /** The field's words, in full. */
  value: string
  /** Where the caret sits in them. */
  caretAt: number
  /** Whether the last move was the End key. */
  endKeyed: boolean
  /** The field's content width, so the mirror wraps where it wraps. */
  width: number
  /** Every copied style, in CARET_MIRRORED_PROPERTIES order. */
  copied: readonly string[]
  /** Whether the field is a single-line input, whose line is centred. */
  singleLine: boolean
  /** The field's content height, used only to centre a single-line input. */
  contentHeight: number
  /** The field's own line height and font size, for a caret that measured no height. */
  fallbackLine: number
  fallbackFont: number
}

/**
 * Measure a plain field's caret through a mirror: the words before the caret
 * go in as text, the rest into a marker span whose own box is the caret.
 */
export function takePlainSpot(request: MirrorRequest, probeHome: Element): CaretSpot | null {
  const mirror = document.createElement('div')
  mirror.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;'
    + 'margin:0;border:0;box-sizing:content-box;height:auto;overflow:hidden'
  for (const [index, name] of CARET_MIRRORED_PROPERTIES.entries()) mirror.style.setProperty(name, request.copied[index] ?? '')
  mirror.style.width = request.width + 'px'
  const marker = document.createElement('span')
  mirror.textContent = request.value.slice(0, request.caretAt)
  // An empty back half (the caret at the very end) needs a zero-width space for
  // the empty line after a trailing newline to have a line box at all.
  marker.textContent = request.value.slice(request.caretAt) || '\u200b'
  mirror.appendChild(marker)
  probeHome.appendChild(mirror)
  const mirrorRect = mirror.getBoundingClientRect()
  let spot = marker.getClientRects()[0]
  let edge = spot === undefined ? undefined : spot.left
  const before = mirror.firstChild
  if (request.endKeyed && spot !== undefined && before instanceof Text && request.caretAt > 0
    && request.value[request.caretAt - 1] !== '\n') {
    const previous = document.createRange()
    previous.setStart(before, request.caretAt - 1)
    previous.setEnd(before, request.caretAt)
    const rects = previous.getClientRects()
    const last = rects[rects.length - 1]
    // Only a previous character on a higher line means a soft wrap.
    if (last !== undefined && last.top < spot.top - 1) {
      spot = last
      edge = last.right
    }
  }
  mirror.remove()
  if (spot === undefined || edge === undefined) return null
  // Centre a single-line input's line; a textarea already lays out from the top.
  let dy = spot.top - mirrorRect.top
  if (request.singleLine) dy += Math.max(0, (request.contentHeight - spot.height) / 2)
  // A caret that measured no height is no caret at all: the field's own line
  // height stands in, and past that its font size.
  const height = spot.height > 0 ? spot.height : (Number.isFinite(request.fallbackLine) ? request.fallbackLine : request.fallbackFont * 1.4)
  return { dx: edge - mirrorRect.left, dy, height }
}

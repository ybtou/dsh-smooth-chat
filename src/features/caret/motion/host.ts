import { CARET_COLOR_PROPERTY } from './params'

/**
 * What the drawn caret needs to know about the container it stands in. Every
 * read here happens in a frame's read phase: a style read after a feature has
 * written this frame pays for the layout that write dirtied.
 */

/** A host's display and position, which decide whether a layer can stand on it. */
export interface CaretHostShape {
  display: string
  position: string
}

/** A host's padding-box border and its own scroll. */
export interface CaretHostEdge {
  clientLeft: number
  clientTop: number
  scrollLeft: number
  scrollTop: number
}

/** The host's display and position. */
export function readHostShape(host: HTMLElement): CaretHostShape {
  const style = getComputedStyle(host)
  return { display: style.display, position: style.position }
}

/** The host's padding-box border and its own scroll. */
export function readHostEdge(host: HTMLElement): CaretHostEdge {
  return {
    clientLeft: host.clientLeft,
    clientTop: host.clientTop,
    scrollLeft: host.scrollLeft,
    scrollTop: host.scrollTop,
  }
}

/**
 * Read the native caret's colour at the moment of taking over, so the drawn one
 * can be painted with it.
 *
 * It is only readable while the mark is not written yet; afterwards the computed
 * value is transparent. An auto colour follows the text colour, and so does a
 * colour another plugin already pressed down — copying transparent would draw
 * nothing at all.
 */
export function nativeCaretColour(input: HTMLElement) {
  const style = getComputedStyle(input)
  return style.caretColor === 'auto' || style.caretColor === 'rgba(0, 0, 0, 0)' ? style.color : style.caretColor
}

/** Write the colour the read phase took into the drawn caret. */
export function adoptCaretColour(colour: string, caret: HTMLElement) {
  caret.style.setProperty(CARET_COLOR_PROPERTY, colour)
}

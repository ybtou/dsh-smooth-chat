/**
 * The colour a streamed segment fades in from: read once per shape, written in
 * one write phase.
 *
 * The colour has to be the one the markup layer actually paints (a link's
 * token, a syntax colour, a list marker), so it can only be had by reading the
 * element's computed style — and that read is a forced style resolution. Two
 * things make it cheap: the answer is remembered under the element's *shape*
 * (theme, tag, class, parent's tag and class), so elements shaped alike share
 * one read; and the reads are gathered and run before any of the writes.
 *
 * That second part is what this module exists for. Reading a colour after
 * writing a mark or an inline variable resolves the page's styles again: the
 * write made them stale. A scan that published element by element therefore
 * paid one full style resolution *per element* — and a summary closes several
 * new shapes per batch (a heading, a list item, a table cell), which is why the
 * stalls were worst there. `queue` collects, `flush` reads every shape first and
 * only then writes.
 *
 * An inline variable is itself a style invalidation, so nothing is written when
 * the value is already there — inherited from a parent or set on the element.
 */

import { DARK_THEME_ATTRIBUTE } from '@dsh-smooth-chat/contracts/dom'
import { CHAT_REVEAL_RUN_ATTR } from '../../constants'
import { CHAT_REVEAL_COLOR_VAR } from './reveal-params'

/** The colour publisher the scan and the painter share. */
export interface RunColourPublisher {
  /** Ask for an element's colour to be published; no DOM is read or written yet. */
  queue(element: HTMLElement | null): void
  /** Read every queued shape, then write the marks and variables. */
  flush(): void
  /** Drop what is queued: a session change ends the elements' meaning. */
  forget(): void
}

/** What decides an element's colour: the theme and its place in the markup. */
function shapeOf(element: Element) {
  const theme = document.body.hasAttribute(DARK_THEME_ATTRIBUTE) ? 'dark' : 'light'
  const parent = element.parentElement
  const parentShape = parent === null ? '' : `${parent.tagName}.${parent.getAttribute('class') ?? ''}`
  return `${theme}|${element.tagName}.${element.getAttribute('class') ?? ''}<${parentShape}`
}

export function createRunColourPublisher(): RunColourPublisher {
  /** The colour last read for each shape. */
  const colours = new Map<string, string>()
  /** The shape each element was last read under. */
  const shipped = new WeakMap<Element, string>()
  /** This batch's elements, in the order they were asked for, with the shape each was read under. */
  const pending: { element: HTMLElement, shape: string }[] = []
  /** Whether an element is already in `pending`. */
  const queued = new Set<HTMLElement>()

  return {
    queue(element) {
      // A detached element paints nothing and has no computed colour to keep.
      if (element === null || !element.isConnected || queued.has(element)) return
      // Already published under this shape: nothing to read, nothing to write.
      const shape = shapeOf(element)
      if (shipped.get(element) === shape) return
      queued.add(element)
      pending.push({ element, shape })
    },
    flush() {
      if (pending.length === 0) return
      // The read phase: every colour is read before any mark or variable is
      // written, so the page's stale styles are resolved once for the batch.
      for (const { element, shape } of pending) {
        if (!element.isConnected) continue
        if (colours.has(shape)) continue
        colours.set(shape, window.getComputedStyle(element).color)
      }
      // The write phase: the step rules name this mark as their subject (D107);
      // the element that carries text is the only thing a highlight can be
      // drawn on, and marking it is what keeps each batch from re-matching the
      // streaming block whole.
      for (const { element, shape } of pending) {
        if (!element.isConnected) continue
        shipped.set(element, shape)
        if (!element.hasAttribute(CHAT_REVEAL_RUN_ATTR)) element.setAttribute(CHAT_REVEAL_RUN_ATTR, '')
        const color = colours.get(shape)
        if (color === undefined) continue
        if (element.style.getPropertyValue(CHAT_REVEAL_COLOR_VAR) === color) continue
        if ((element.parentElement?.style.getPropertyValue(CHAT_REVEAL_COLOR_VAR) ?? '') === color) continue
        element.style.setProperty(CHAT_REVEAL_COLOR_VAR, color)
      }
      pending.length = 0
      queued.clear()
    },
    forget() {
      pending.length = 0
      queued.clear()
    },
  }
}

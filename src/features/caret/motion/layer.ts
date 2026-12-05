import { CARET_ATTR, CARET_HOST_ATTR, CARET_LAYER_ATTR, CARET_VISIBLE_ATTR, QUIET_ATTR } from '../../../constants'
import { type CaretHostShape, readHostShape } from './host'

/**
 * The drawn caret standing on one surface's container. A surface's caret is
 * built once and reused while its container stays the same; a re-render that
 * takes the caret away with it is put back.
 */

/** One surface's drawn state: the drawn caret, whether it shows, and the container it sits in (marked when the skin made it a positioning context). */
export interface CaretLayer {
  caret: HTMLDivElement
  visible: boolean
  host: HTMLElement
  markedHost: boolean
}

/** Stop showing a drawn caret, keeping it mounted. */
export function hideCaret(layer: CaretLayer) {
  layer.caret.removeAttribute(CARET_VISIBLE_ATTR)
  layer.visible = false
}

/** Take a surface's drawn state away whole: the caret, the mark, and any positioning context lent to its parent. */
export function releaseCaret(input: HTMLElement, layer: CaretLayer) {
  layer.caret.remove()
  input.removeAttribute(CARET_ATTR)
  if (layer.markedHost) layer.host.removeAttribute(CARET_HOST_ATTR)
}

/** What building a layer needs from the motion that owns it. */
export interface CaretLayerDeps {
  /** The layer standing on each surface right now. */
  layers: Map<HTMLElement, CaretLayer>
  /** Watch a rich surface's content, editability and size. */
  observeComposer(input: HTMLElement): void
}

/**
 * This surface's drawn caret; one is built when there is none.
 *
 * @param hostShape - the parent's display and position, read in the pass's read
 *     phase; null when the read phase found a layer standing on that parent.
 */
export function layerFor(input: HTMLElement, hostShape: CaretHostShape | null, deps: CaretLayerDeps): CaretLayer | null {
  const host = input.parentElement
  if (host === null) return null
  const known = deps.layers.get(input)
  if (known !== undefined && known.host === host) {
    // A React re-render takes the caret away with it: put it back and let it
    // land afresh.
    if (known.caret.isConnected) return known
    host.appendChild(known.caret)
    known.visible = false
    return known
  }
  // The parent changed: the old state goes whole and is rebuilt on the new parent.
  if (known !== undefined) {
    releaseCaret(input, known)
    deps.layers.delete(input)
  }
  // The drawn caret is placed against the container's padding box, so the
  // container has to be a positioning context. When it is not, a mark is written
  // and the stylesheet turns it relative. A display: contents container has no
  // box of its own, and marking it would do nothing: better to leave the native
  // caret alone. A layer the read phase found standing and the write phase finds
  // gone has its parent read here, outside the pass.
  const shape = hostShape ?? readHostShape(host)
  if (shape.display === 'contents') return null
  const markedHost = shape.position === 'static'
  if (markedHost) host.setAttribute(CARET_HOST_ATTR, '')
  const caret = document.createElement('div')
  caret.setAttribute(CARET_LAYER_ATTR, '')
  // The scheduler reads the insertion of a marked node as no change (D40).
  caret.setAttribute(QUIET_ATTR, '')
  host.appendChild(caret)
  if (input.isContentEditable) deps.observeComposer(input)
  const layer = { caret, visible: false, host, markedHost }
  deps.layers.set(input, layer)
  return layer
}

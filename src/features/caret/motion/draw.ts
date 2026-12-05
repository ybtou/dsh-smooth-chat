import { inPagePixels } from '../../../shared/page-zoom'
import { CARET_VISIBLE_ATTR } from '../../../constants'
import { type CaretHostEdge, readHostEdge } from './host'
import type { CaretLayer } from './layer'
import { CARET_BLINK_NAME, type CaretBox } from './params'

/** What a landing needs from the motion that owns the layer. */
export interface CaretDrawDeps {
  /** Whether the motion has been torn down; a queued frame must not write after it. */
  isDisposed(): boolean
  /** Cancel the last landing frame and queue this one, tracked so the teardown cancels it too. */
  queueTransitionFrame(write: () => void): void
}

/**
 * Put the drawn caret on this viewport box.
 *
 * @param hostRect - the host's box, read in the pass's read phase; null when the
 *     layer was rebuilt onto another host and it has to be read here.
 * @param hostEdge - the host's border and scroll, read with the box; null for
 *     the same reason.
 */
export function drawCaret(
  layer: CaretLayer,
  box: CaretBox,
  hostRect: DOMRect | null,
  hostEdge: CaretHostEdge | null,
  deps: CaretDrawDeps,
) {
  // Absolute positioning goes by the container's padding box and follows its
  // own scroll: the border comes off the difference and the scrolled distance
  // goes back on. The measurement is in the viewport's pixels and the layer is
  // placed in the page's own, which the reader's page zoom scales.
  const rect = hostRect ?? layer.host.getBoundingClientRect()
  const edge = hostEdge ?? readHostEdge(layer.host)
  // Snapped to whole pixels. The native caret sits on the pixel grid, and a box
  // landing on a fraction gets antialiased into a grey fringe that reads as a
  // different caret. The cost is up to half a pixel, which is invisible.
  const left = Math.round(inPagePixels(box.left - rect.left) - edge.clientLeft + edge.scrollLeft)
  const top = Math.round(inPagePixels(box.top - rect.top) - edge.clientTop + edge.scrollTop)
  // The frame that lands without a transition has to arrive instantly; the
  // transition comes back on the next one.
  const fresh = !layer.visible
  if (fresh) layer.caret.style.transitionProperty = 'none'
  layer.caret.style.transform = 'translate(' + left + 'px, ' + top + 'px)'
  layer.caret.style.height = inPagePixels(box.height) + 'px'
  if (fresh) {
    deps.queueTransitionFrame(() => {
      if (deps.isDisposed()) return
      layer.caret.style.transitionProperty = ''
    })
  }
  if (fresh) {
    layer.visible = true
    layer.caret.setAttribute(CARET_VISIBLE_ATTR, '')
  }
  // Every move restarts the blink: caught on the dark half of the cycle, a
  // reader would think the caret did not keep up. Only the blink is restarted —
  // getAnimations() also holds the travel transition this very method drives,
  // and pulling that back would make steady typing arrive one grid step at a
  // time.
  for (const animation of layer.caret.getAnimations()) {
    if (animation instanceof CSSAnimation && animation.animationName === CARET_BLINK_NAME) animation.currentTime = 0
  }
}

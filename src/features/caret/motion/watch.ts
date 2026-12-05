import { observeSize, subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { CARET_ATTR } from '../../../constants'
import { caretSurfaceOf } from '../surface'
import { CARET_FOCUS_SETTLE_MS } from './params'

/**
 * The changes no selection event reports: an editable surface's content,
 * editability or identity changing, and the focus landing somewhere with no
 * caret drawn yet.
 */

export interface SurfaceWatchDeps {
  /** Queue a sync for the next frame. */
  queue(): void
}

export function createSurfaceWatch(deps: SurfaceWatchDeps) {
  /** The rich surfaces watched, each with what stops watching it. */
  const watchedSurfaces = new Map<HTMLElement, () => void>()
  /** The settle a focus change waits out before the surface is looked at again. */
  let focusSettleTimer: number | null = null

  /**
   * An editable surface's content, editability or identity changed.
   *
   * selectionchange does not cover those silent changes: clearing a draft need
   * not move the selection and the browser fires nothing at all; on a session
   * switch the editor is still binding and contenteditable goes false for a
   * moment, the browser takes the focus away, and its return is another event
   * that never comes. The plain surface does not ride this: its content is not
   * in the DOM.
   */
  const onContentChange = () => {
    deps.queue()
  }

  /** Watch a rich surface. Watching the same one twice is idempotent; a surface that has left the page is let go here. */
  const observeComposer = (input: HTMLElement) => {
    for (const [surface, stop] of watchedSurfaces) {
      if (surface.isConnected) continue
      stop()
      watchedSurfaces.delete(surface)
    }
    if (watchedSurfaces.has(input)) return
    const stopMutations = subscribeMutations(input, {
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: ['contenteditable', 'data-composer-input'],
    }, onContentChange)
    // Lines can change height with no edit and no selection event: the draft's
    // in-place rendering resizes them in a frame's write phase, after this
    // frame's measurement was read. The surface's size moving says so.
    const stopSize = observeSize(input, onContentChange)
    watchedSurfaces.set(input, () => {
      stopMutations()
      stopSize()
    })
  }

  /** Stop watching one surface, the one whose caret went away with it. */
  const dropWatch = (input: HTMLElement) => {
    const stop = watchedSurfaces.get(input)
    if (stop === undefined) return
    stop()
    watchedSurfaces.delete(input)
  }

  /** The focus is on this surface and no caret has been drawn yet: the gap a session switch leaves. */
  const needsTakeover = () => {
    const active = document.activeElement
    if (!(active instanceof HTMLElement) || caretSurfaceOf(active) === null) return false
    return !active.hasAttribute(CARET_ATTR)
  }

  /**
   * Look again after a focus change.
   *
   * A session switch leaves a few frames between the focus leaving the old
   * surface and landing on the new one, with no event in between: the browser
   * moves the selection silently, and focusin does not even always arrive. Both
   * directions are listened for, since either can be the last word. Only a
   * surface not taken over yet is looked at again — an already drawn caret is
   * left alone, or its blink would restart.
   */
  const syncAfterFocusChange = () => {
    deps.queue()
    // One settle at a time: a focus change during the wait replaces it, the way
    // the wait itself is about the surface the last change landed on.
    if (focusSettleTimer !== null) window.clearTimeout(focusSettleTimer)
    focusSettleTimer = window.setTimeout(() => {
      focusSettleTimer = null
      if (needsTakeover()) deps.queue()
    }, CARET_FOCUS_SETTLE_MS)
  }

  /** Take every watch and the settle away; nothing may survive the teardown. */
  const stopAll = () => {
    if (focusSettleTimer !== null) window.clearTimeout(focusSettleTimer)
    focusSettleTimer = null
    for (const stop of watchedSurfaces.values()) stop()
    watchedSurfaces.clear()
  }

  return { observeComposer, dropWatch, syncAfterFocusChange, stopAll }
}
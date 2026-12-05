/**
 * Every listener the caret motion holds, bound and unbound in one place: an
 * add/remove pair split across two functions drifts, and a listener left behind
 * keeps drawing into a torn-down layer.
 */

/** What the motion does when the page speaks. */
export interface CaretEventHandlers {
  /** Look at the focused surface on the next frame. */
  sync(): void
  /** The focus moved: sync now and once more after the settle. */
  afterFocusChange(): void
  /** Any input resets the End leaning. */
  typed(): void
  /** Note whether this move was End. */
  key(event: KeyboardEvent): void
  /** A pointer decides where the caret lands, so the End leaning goes. */
  clearEndKey(): void
  /** A plain surface scrolled on its own. */
  plainScroll(target: EventTarget | null): void
  /** A field's words changed, sometimes with no selection change at all. */
  fieldInput(target: EventTarget | null): void
  compositionStart(): void
  compositionEnd(): void
  /** @returns whether the loaded faces wrap a surface the caret has measured. */
  facesLoaded(event: FontFaceSetLoadEvent): boolean
}

/** Attach every listener; the returned function detaches exactly those. */
export function bindCaretEvents(handlers: CaretEventHandlers) {
  const onSelectionChange = () => handlers.sync()
  const onFocusChange = () => handlers.afterFocusChange()
  const onBeforeInput = () => handlers.typed()
  const onKeyDown = (event: KeyboardEvent) => handlers.key(event)
  const onPointerDown = () => handlers.clearEndKey()
  // scroll does not bubble, hence the capture listener; every scroll on the page
  // passes here and only a surface already taken over is acted on.
  const onScroll = (event: Event) => handlers.plainScroll(event.target)
  const onInput = (event: Event) => handlers.fieldInput(event.target)
  const onCompositionStart = () => handlers.compositionStart()
  const onCompositionEnd = () => handlers.compositionEnd()
  const onResize = () => handlers.sync()
  const onFacesLoaded = (event: FontFaceSetLoadEvent) => {
    if (handlers.facesLoaded(event)) handlers.sync()
  }

  document.addEventListener('selectionchange', onSelectionChange)
  document.addEventListener('focusin', onFocusChange)
  document.addEventListener('focusout', onFocusChange)
  // Any input resets the End leaning: it arrives before selectionchange.
  document.addEventListener('beforeinput', onBeforeInput)
  document.addEventListener('input', onInput, true)
  document.addEventListener('compositionstart', onCompositionStart, true)
  document.addEventListener('compositionend', onCompositionEnd, true)
  // Which side of a soft wrap is meant: whether the last move was End.
  document.addEventListener('keydown', onKeyDown, true)
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('scroll', onScroll, { capture: true, passive: true })
  window.addEventListener('resize', onResize)
  document.fonts.addEventListener('loadingdone', onFacesLoaded)

  return () => {
    document.removeEventListener('selectionchange', onSelectionChange)
    document.removeEventListener('focusin', onFocusChange)
    document.removeEventListener('focusout', onFocusChange)
    document.removeEventListener('beforeinput', onBeforeInput)
    document.removeEventListener('input', onInput, true)
    document.removeEventListener('compositionstart', onCompositionStart, true)
    document.removeEventListener('compositionend', onCompositionEnd, true)
    document.removeEventListener('keydown', onKeyDown, true)
    document.removeEventListener('pointerdown', onPointerDown, true)
    document.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('resize', onResize)
    document.fonts.removeEventListener('loadingdone', onFacesLoaded)
  }
}

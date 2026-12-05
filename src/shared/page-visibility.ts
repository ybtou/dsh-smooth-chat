/**
 * Whether the page is on screen, and a way to hear it change.
 *
 * A page away from the screen must not keep running frames: the effort field's
 * loop stops when it is hidden and restarts from now on return rather than
 * replaying the absence. Losing focus alone does not count — a reader with the
 * window behind another one still watches the answer arrive — so only
 * `visibilitychange` answers here.
 *
 * Upstream also writes a body mark and notifies through a shared bus; this port
 * keeps the two things its caller asks for, and the listener set is local to
 * this module so nothing has to be installed before a subscription is honoured.
 */

/** The listeners told when the page leaves or returns. */
const listeners = new Set<(hidden: boolean) => void>()

let watching = false

function onVisibilityChange() {
  const hidden = pageHidden()
  for (const listener of listeners) listener(hidden)
}

/** Whether the page is off screen right now. */
export function pageHidden() {
  return document.visibilityState === 'hidden'
}

/**
 * Observe the page leaving the screen and coming back.
 * @param listener - told once per change, with the state after it.
 * @returns the unsubscriber.
 */
export function subscribePageHidden(listener: (hidden: boolean) => void) {
  listeners.add(listener)
  if (!watching) {
    document.addEventListener('visibilitychange', onVisibilityChange)
    watching = true
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && watching) {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      watching = false
    }
  }
}

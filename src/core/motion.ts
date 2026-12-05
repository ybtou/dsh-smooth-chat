/**
 * The one motion answer this plugin has: always.
 *
 * Upstream resolves a reader's choice (always / follow the system / reduced)
 * onto a body attribute and lets every engine stand down under "reduced". This
 * plugin ships none of that: the animation is always on, so the answer the
 * engines ask for is a constant, and no system flag stops a motion. Keeping the
 * function (rather than deleting the branches) leaves every engine's gate in
 * place, so a reader who later wants a switch has one place to add it.
 */

/** Whether the page must hold its animations still right now: never. */
export function motionReduced() {
  return false
}

/** Whether the system asks for reduced motion: asked by the fold for one host-owned roll only, and ignored here like the rest. */
export function systemPrefersReducedMotion() {
  return false
}

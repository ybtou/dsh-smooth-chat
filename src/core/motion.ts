import { CHAT_MOTION_ATTR, MOTION_REDUCED } from '../constants'

/**
 * The one motion answer this plugin has: the system's.
 *
 * This used to be a constant `false` — the port left the reader's choice out and
 * kept every animation on. That answer reached the engines only: the fold's
 * entrance is `@starting-style` plus a transition, with no script in the path, so
 * a reader whose system asked for reduced motion still got the fade and the 2px
 * rise. The answer is now resolved here, published on the body by
 * installMotionAttribute, and every gate — engine or stylesheet — reads the same
 * thing.
 */

/** The media query the reader's system answers with, kept once: matchMedia allocates a list per call. */
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'

/** The system's answer right now, off the query above. */
function prefersReduced() {
  return typeof matchMedia === 'function' && matchMedia(REDUCED_QUERY).matches
}

/**
 * Whether the page must hold its animations still right now.
 *
 * The system's own answer. This used to be a constant `false` — the port left the
 * reader's choice out and kept the motion always on — and the stylesheet had no
 * way to hear it: the fold's entrance is `@starting-style` plus a transition, with
 * no script in the path. Resolved here so the engines and the stylesheet give the
 * same answer.
 */
export function motionReduced() {
  return prefersReduced()
}

/** Whether the system asks for reduced motion: the same answer motionReduced gives, named for the call sites that ask it directly. */
export function systemPrefersReducedMotion() {
  return prefersReduced()
}

/**
 * Publish the reader's motion answer on the body, once per page.
 *
 * The stylesheet needs it: the fold's entrance is `@starting-style` and a
 * transition, and no script sits between the reader's system setting and that
 * rule. The attribute is written before the first frame and again whenever the
 * system setting changes, so a stylesheet gate and a `motionReduced()` gate
 * never disagree.
 *
 * @returns the unsubscribe; the attribute is left as it stands.
 */
export function installMotionAttribute() {
  const publish = () => {
    if (motionReduced()) document.body.setAttribute(CHAT_MOTION_ATTR, MOTION_REDUCED)
    else document.body.removeAttribute(CHAT_MOTION_ATTR)
  }
  publish()
  if (typeof matchMedia !== 'function') return () => {}
  const list = matchMedia(REDUCED_QUERY)
  list.addEventListener('change', publish)
  return () => list.removeEventListener('change', publish)
}

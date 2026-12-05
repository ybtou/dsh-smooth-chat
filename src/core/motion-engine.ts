/**
 * Run one motion engine. Upstream takes the engine down when the reader asks
 * for reduced motion; this plugin's answer is always "animate", so the engine is
 * made once and the body attribute its stylesheet hangs off is written for it.
 * The shape is kept so a teardown still has one place to take both down.
 *
 * @param attribute - the body attribute the feature's rules are gated on, or
 *        null when the engine draws its motion itself and no rule reads it.
 * @param create - makes the engine, or answers null where the browser cannot
 *        draw it at all; the attribute is written only for an engine that runs.
 * @returns the teardown: the engine is gone and the attribute with it.
 */
export function keepMotionEngine(attribute: string | null, create: () => (() => void) | null): () => void {
  const engine = create()
  if (engine !== null && attribute !== null) document.body.setAttribute(attribute, '')
  return () => {
    if (attribute !== null) document.body.removeAttribute(attribute)
    engine?.()
  }
}

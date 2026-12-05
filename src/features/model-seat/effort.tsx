import * as React from 'react'
import { createEffortControl } from './effort-slider'
import { ladderOf, readEffort } from './effort-reading'
import type { EffortModel, EffortReading } from './effort-reading'
import { paintEffortTint } from './tint'
import { MODEL_EFFORT_DEFAULT } from '../../shared/model-labels'

/**
 * The reasoning level, as the theme package draws it: a word beside the model's
 * name, and a card of its own holding the slider.
 *
 * The level and the model are two decisions with two different cadences — the
 * model changes rarely, the level is nudged often — so upstream gives the level
 * its own hit area and its own card. This component keeps that shape: the
 * trigger is one word on the accent ramp, and pressing it opens a card that
 * holds nothing but the slider (effort-slider.ts, ported verbatim).
 */

/** The reading one model resolves to, memoized on the things that change it. */
export function useEffortReading(model: EffortModel | null, reasoningEffort: string | undefined): EffortReading | null {
  return React.useMemo(() => readEffort(model, reasoningEffort), [model, reasoningEffort])
}

/**
 * The level's word beside the model's name: the rung in force, on the accent
 * ramp when the reader keeps the accent switch on.
 *
 * @param props.reading - the ladder and the rung, or null when the model names
 *     no levels (the trigger is absent then, exactly as upstream removes it).
 * @param props.accent - the reader's accent switch.
 * @param props.open - whether the level's card stands open.
 * @param props.press - opens or closes that card.
 */
export function EffortTrigger(props: { reading: EffortReading | null, accent: boolean, open: boolean, press(): void }) {
  const ref = React.useRef<HTMLSpanElement | null>(null)
  const ladder = React.useMemo(() => ladderOf(props.reading, MODEL_EFFORT_DEFAULT), [props.reading])
  React.useEffect(() => {
    if (ref.current !== null) paintEffortTint(ref.current, ladder.steps, ladder.index, props.accent)
  }, [ladder, props.accent])
  if (props.reading === null) return null
  return (
    <button
      type="button"
      className="dsh-smooth-chat-seat-level"
      aria-haspopup="dialog"
      aria-expanded={props.open}
      title={'推理等级：' + props.reading.label}
      onClick={props.press}
    >
      <span className="dsh-smooth-chat-effort-name" ref={ref}>{props.reading.label}</span>
    </button>
  )
}

/**
 * The level's own card: the slider, and nothing else.
 *
 * The slider is built once and never detached — a detach mid-gesture drops the
 * pointer capture and a re-insertion restarts its CSS animations — so this
 * component mounts it once and drives it through `update()`. The first update
 * runs before the card has laid out, which the field reads as "no box"; one
 * frame later the box is real, so it is asked again.
 *
 * @param props.reading - the ladder to draw, or null while the model names none.
 * @param props.pick - commits one level; `undefined` is the model's own default.
 */
export function EffortCard(props: { reading: EffortReading | null, pick(levelId: string | undefined): void }) {
  const host = React.useRef<HTMLDivElement | null>(null)
  const control = React.useRef<ReturnType<typeof createEffortControl> | null>(null)
  const reading = React.useRef<EffortReading | null>(props.reading)
  reading.current = props.reading
  const pick = React.useRef(props.pick)
  pick.current = props.pick
  const empty = props.reading === null

  React.useEffect(() => {
    if (empty) return
    let made: ReturnType<typeof createEffortControl>
    try {
      made = createEffortControl({
        read: () => reading.current,
        onPick: (levelId) => pick.current(levelId),
      })
      control.current = made
      host.current?.appendChild(made.el)
      made.update()
    } catch (error) {
      // The field refuses to paint when a token it reads cannot be resolved
      // (matrix.ts says so, once, rather than inventing a colour). Upstream
      // rides that on a scheduler boundary; this plugin has none, and a throw in
      // an effect unmounts the whole seat — the reader loses the model list over
      // a colour. Report it and leave the card without a field.
      control.current = null
      console.error('dsh-smooth-chat: the reasoning field could not be built', error)
      return
    }
    // The first update ran before the card laid out, which the field reads as
    // "no box"; one frame later the box is real, so it is asked again.
    const again = window.requestAnimationFrame(() => {
      try { made.update() } catch { /* already reported at build time */ }
    })
    return () => {
      control.current = null
      window.cancelAnimationFrame(again)
      made.dispose()
      made.el.remove()
    }
  }, [empty])

  // Every catalog change is one update: the control reads the ladder itself, so
  // it decides whether the knob moves, and its own same-value guards keep a
  // re-write from restarting a glide.
  React.useEffect(() => {
    if (!empty) control.current?.update()
  }, [props.reading, empty])

  if (empty) return null
  return <div className="dsh-smooth-chat-effort-slot" ref={host} />
}

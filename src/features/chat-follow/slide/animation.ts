import { motionEase } from '../../../shared/motion'
import { GLIDE_EASE_TOKEN } from './params'
import { slideCarried, type SlideRun } from './timing'

/** The column's slide and its counter-slides, as one handle: one replace-mode animation at a time. */
export interface SlideAnimation {
  /** Slide the column from `from` back to its place, the counters the other way. */
  start(flow: HTMLElement, counters: readonly HTMLElement[], from: number, duration: number): void
  /** Whether a slide is in flight, whether or not its clock has run out. */
  running(): boolean
  /** The distance the running slide still carries, off the wall clock and its curve. */
  carried(): number
  /** End the running slide where it is: the column and its counter-slid elements land at rest together. */
  stop(): void
  /**
   * End the counter-slides where they stand and leave the column's own slide running.
   *
   * The counters exist because the live row and a stuck thinking header are pinned
   * to the viewport and would otherwise ride the column's offset. When one of them
   * is removed or released, only its counter has to go: cancelling the column too
   * drops whatever distance the slide still carried in a single frame, which is the
   * column jumping at exactly the moment the answer finishes.
   */
  dropCounters(): void
}

export function createSlideAnimation(): SlideAnimation {
  /** The slide running now, or null. */
  let glide: SlideRun | null = null
  /**
   * The column drawn at its slide's starting offset before that slide exists.
   * An animation made in a frame is not sampled in it: the host's write would
   * paint in that frame and the offset would arrive one frame later, which is
   * the write itself visible as a step. The offset is written inline for that
   * one frame; the animation overrides it from the next frame on, and every
   * path that ends a slide takes it off.
   */
  let inlineOffset: HTMLElement | null = null

  const clearInlineOffset = () => {
    if (inlineOffset === null) return
    inlineOffset.style.removeProperty('transform')
    inlineOffset = null
  }

  const stop = () => {
    clearInlineOffset()
    if (glide === null) return
    glide.column.cancel()
    for (const counter of glide.counters) counter.cancel()
    glide = null
  }

  const running = () => glide !== null

  const dropCounters = () => {
    if (glide === null) return
    for (const counter of glide.counters) counter.cancel()
    glide.counters = []
  }
  const carried = () => (glide === null ? 0 : slideCarried(glide, performance.now()))

  /** The element a counter-slide holds still, or null once its animation is gone. */
  const counterTarget = (animation: Animation) => {
    const effect = animation.effect
    const target = effect instanceof KeyframeEffect ? effect.target : null
    return target instanceof HTMLElement ? target : null
  }

  /**
   * Whether the counters of the slide in flight hold exactly these elements.
   *
   * Only then can the running animations be re-timed instead of rebuilt: a counter
   * set that changed needs a new animation for the element that joined or left.
   */
  const sameCounters = (counters: readonly HTMLElement[]) => {
    if (glide === null || glide.counters.length !== counters.length) return false
    for (let index = 0; index < counters.length; index += 1) {
      if (counterTarget(glide.counters[index]!) !== counters[index]) return false
    }
    return true
  }

  const start = (flow: HTMLElement, counters: readonly HTMLElement[], from: number, duration: number) => {
    const timing = { duration, easing: motionEase(GLIDE_EASE_TOKEN) }
    // The same column and the same counters: re-time what is already running.
    // A roll resizes the column every frame, so this path is the fold's own case —
    // a fresh Animation object per frame is allocation the compositor then has to
    // set up again, which is what a reader feels as the door stuttering.
    if (glide !== null && sameCounters(counters) && counterTarget(glide.column) === flow) {
      const columnEffect = glide.column.effect as KeyframeEffect
      columnEffect.setKeyframes([{ transform: `translateY(${from}px)` }, { transform: 'translateY(0px)' }])
      columnEffect.updateTiming(timing)
      glide.column.currentTime = 0
      for (const [index, counter] of glide.counters.entries()) {
        const effect = counter.effect
        if (!(effect instanceof KeyframeEffect)) continue
        effect.setKeyframes([{ transform: `translateY(${-from}px)` }, { transform: 'translateY(0px)' }])
        effect.updateTiming(timing)
        counter.currentTime = 0
        void index
      }
      glide.from = from
      glide.duration = duration
      glide.madeAt = performance.now()
      clearInlineOffset()
      return
    }
    stop()
    // This frame's paint: the offset the write just took away, put back before
    // the animation exists (see inlineOffset).
    clearInlineOffset()
    flow.style.transform = `translateY(${from}px)`
    inlineOffset = flow
    const columnSlide = flow.animate([{ transform: `translateY(${from}px)` }, { transform: 'translateY(0px)' }], timing)
    const counterFrames = [{ transform: `translateY(${-from}px)` }, { transform: 'translateY(0px)' }]
    const made = counters.map((element) => element.animate(counterFrames, timing))
    const running: SlideRun = { column: columnSlide, counters: made, from, duration, madeAt: performance.now() }
    // The inline offset is what this slide leaves behind if nothing takes it
    // off again, and an offset that outlives its animation is a column drawn
    // below its place for good. `finish` is the ordinary end; `cancel` is
    // every other one — the element replaced under the animation, the page
    // torn down, a newer slide taking over.
    const settle = () => {
      if (glide !== running) return
      glide = null
      clearInlineOffset()
    }
    columnSlide.onfinish = () => {
      settle()
      // A finished animation keeps its last keyframe while it is only filled:
      // that fill outranks an inline transform, so the next slide's first frame
      // would paint the host's write instead of its own offset.
      columnSlide.cancel()
    }
    columnSlide.oncancel = settle
    glide = running
  }

  return { start, running, carried, stop, dropCounters }
}
import { createElement, useEffect, useRef, useState } from 'react'
import type { ComponentType } from 'react'
import { hostSlots } from '@dsh-smooth-chat/engine/host-services'
import type { HostChatBlock } from '@dsh-smooth-chat/contracts/services'
import { wrapSlotKey } from '../chat-table-tail/slot-patch'
import { nextRevealLength, revealPrefix, textLength } from './pace'

/** The slot holding the chat rows. */
const NODE_SLOT = 'conversation.chat.node'
/** The cell the flow dispatches an assistant step to. */
const STEP_KEY = 'assistant-step'
/** Cap the redraw at 60 Hz even on a faster display. */
const PAINT_INTERVAL_MS = 1000 / 60
/** A frame this slow means the pacing is not paying for itself. */
const SLOW_FRAME_MS = 34
/** How many slow frames in a row before the reserve is handed over whole. */
const DEGRADE_AFTER_SLOW_FRAMES = 3

/** What this feature reads off the props the host hands a Chat node renderer. */
interface ChatNodeProps {
  node?: { data?: { blocks?: readonly HostChatBlock[], status?: string } }
}

/**
 * Draw the answer on its own clock instead of the model's.
 *
 * A host renders the tail of a streaming answer from the text it was handed, so
 * a delivery gap and a burst are drawn as a freeze and then a wall. Handing the
 * row a prefix of that text, advanced a step per frame, puts a reserve of about
 * one catch-up interval in hand: a gap is covered by draining it, and a burst is
 * spread over the same interval instead of landing in one frame.
 *
 * The row is still the host's: process folding, images, file mentions and the
 * stopped state all keep working, and turning the feature off restores that
 * exact component. Only an append is paced; a settled step, a rewrite, a
 * reduced-motion reader and a busy main thread all get the full text at once.
 */
export function install() {
  const slots = hostSlots()
  if (slots === null) return

  return wrapSlotKey(slots, NODE_SLOT, STEP_KEY, (original) => {
    const Original = original as ComponentType<ChatNodeProps>

    /** The host's own view, handed the same props with the answer cut to the clock. */
    function PacedStep(props: ChatNodeProps) {
      const data = props.node?.data
      const blocks = data?.blocks ?? EMPTY
      const running = data?.status === 'running'
      const [revealed, setRevealed] = useState(Number.POSITIVE_INFINITY)
      /** What is on the screen, so the frame loop never reads React state. */
      const shown = useRef(Number.POSITIVE_INFINITY)
      const arrived = useRef(0)
      const frame = useRef<number | null>(null)
      const lastAt = useRef<number | null>(null)
      const slow = useRef(0)
      const degraded = useRef(false)

      useEffect(() => {
        const target = textLength(blocks)
        arrived.current = target
        const stop = () => {
          if (frame.current !== null) cancelAnimationFrame(frame.current)
          frame.current = null
          lastAt.current = null
          slow.current = 0
        }
        /** Hand the whole text over: settled, rewritten, or out of budget. */
        const full = () => {
          stop()
          shown.current = Number.POSITIVE_INFINITY
          setRevealed(Number.POSITIVE_INFINITY)
        }
        // A settled step is finished text, and a reader who asked for less motion
        // is not waiting for a performance.
        if (!running || reducedMotion() || degraded.current) return full()
        // The first sight of a row is history, not stream: never replay it.
        if (shown.current === Number.POSITIVE_INFINITY) {
          shown.current = target
          return stop()
        }
        // A shorter target is a rewrite, not an append: the prefix no longer holds.
        if (target < shown.current) return full()
        if (target === shown.current) return

        const tick = (time: number) => {
          frame.current = null
          const previous = lastAt.current
          if (previous !== null && time - previous > SLOW_FRAME_MS) slow.current += 1
          else slow.current = 0
          if (slow.current >= DEGRADE_AFTER_SLOW_FRAMES) {
            degraded.current = true
            return full()
          }
          // A display faster than 60 Hz gets one step a frame, not two.
          if (previous !== null && time - previous < PAINT_INTERVAL_MS - 1) {
            frame.current = requestAnimationFrame(tick)
            return
          }
          const elapsed = previous === null ? PAINT_INTERVAL_MS : time - previous
          lastAt.current = time
          const next = nextRevealLength(shown.current, arrived.current, elapsed)
          shown.current = next
          setRevealed(next)
          if (next < arrived.current) frame.current = requestAnimationFrame(tick)
        }
        if (frame.current === null) frame.current = requestAnimationFrame(tick)
        return stop
      }, [blocks, running])

      const cut = revealed === Number.POSITIVE_INFINITY ? blocks : revealPrefix(blocks, revealed)
      return createElement(Original, { ...props, node: cut === blocks ? props.node : { ...props.node, data: { ...data, blocks: cut } } })
    }

    return PacedStep
  })
}

/** What a row with no blocks is handed, so the empty case is one constant. */
const EMPTY: readonly HostChatBlock[] = []

/** Whether the reader asked the system for less motion. */
function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

import {
  DISCLOSURE_ROW_SELECTOR,
  FLOW_KIND_ATTRIBUTE,
  PROCESS_GROUP_SELECTOR,
  PROCESS_ROW_SELECTOR,
  SUBTOOL_ROW_SELECTOR,
} from '@dsh-smooth-chat/contracts/dom'
import { subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { keepMotionEngine } from '../../core/motion-engine'
import { fadeInKeyframes } from '../../shared/fade'
import { motionMs } from '../../shared/motion'

/**
 * The most blocks one batch may bring and still count as arrivals. Past this
 * the batch is a body mounted whole — a session switch, a group opened for the
 * first time — and fading every row of it would animate the page rather than
 * the news.
 */
const FADE_ROWS_LIMIT = 4
/**
 * Subtool rows (nested tool calls under `[data-subcalls]`) arrive together when
 * a tool card opens; a single call tree can hold more than four, so they keep
 * their own, higher ceiling instead of being discarded by the ordinary limit.
 */
const SUBTOOL_FADE_LIMIT = 12
/** The fade the streaming answer's characters take; a block arriving beside them takes the same one. */
const FADE_DURATION_MS = motionMs('--dsh-claude-duration-stream-fade')
const FLOW_ROW_SELECTOR = `[${FLOW_KIND_ATTRIBUTE}]`

/**
 * A block the host adds to a process group that already stands fades in: the
 * rows of the group's body, and the block a tool call brings into its own row.
 * Both take the streaming fade, so a row and the text beside it arrive alike.
 */
export function install(): () => void {
  return keepMotionEngine(null, () => {
    /** Blocks already faded: a host that re-renders one in place must not fade it again. */
    const faded = new WeakSet<Element>()

    const fade = (node: HTMLElement) => {
      if (faded.has(node)) return
      faded.add(node)
      node.animate(fadeInKeyframes(), { duration: FADE_DURATION_MS, easing: 'linear', fill: 'none' })
    }

    /**
     * The block a call brings into a row: it holds the call's own row and is not
     * that row. The host's class names carry a hash, so the shape is the mark.
     */
    // The cheap structural tests run first: reading textContent walks the whole
    // added subtree, and most mounts are answered by the shape alone.
    const callBlock = (node: Element) =>
      !node.matches(DISCLOSURE_ROW_SELECTOR)
      && node.querySelector(DISCLOSURE_ROW_SELECTOR) !== null
      && (node.textContent ?? '').trim().length > 0

    const onRecords = (records: MutationRecord[]) => {
      const mounted = new Set<Element>()
      const arrived: HTMLElement[] = []
      const subArrived: HTMLElement[] = []
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue
          if (node.matches(PROCESS_GROUP_SELECTOR)) mounted.add(node)
          for (const group of node.querySelectorAll(PROCESS_GROUP_SELECTOR)) mounted.add(group)
          if (!(node instanceof HTMLElement)) continue
          if (node.matches(SUBTOOL_ROW_SELECTOR)) {
            subArrived.push(node)
            continue
          }
          if (node.matches(PROCESS_ROW_SELECTOR)) {
            arrived.push(node)
            continue
          }
          if (callBlock(node) && node.closest(FLOW_ROW_SELECTOR) !== null) {
            arrived.push(node)
            continue
          }
          for (const row of node.querySelectorAll<HTMLElement>(
            `${PROCESS_ROW_SELECTOR}, ${SUBTOOL_ROW_SELECTOR}`,
          )) {
            if (row.matches(SUBTOOL_ROW_SELECTOR)) subArrived.push(row)
            else arrived.push(row)
          }
        }
      }
      if (arrived.length > 0 && arrived.length <= FADE_ROWS_LIMIT) {
        for (const node of arrived) {
          const group = node.closest(PROCESS_GROUP_SELECTOR)
          if (group !== null && mounted.has(group)) continue
          // A container faded as a callBlock would also wrap subtool rows; let
          // the children fade on their own instead of stacking two opacities.
          if (subArrived.length > 0 && subArrived.some(row => node.contains(row))) continue
          fade(node)
        }
      }
      if (subArrived.length > 0 && subArrived.length <= SUBTOOL_FADE_LIMIT) {
        for (const node of subArrived) {
          const group = node.closest(PROCESS_GROUP_SELECTOR)
          if (group !== null && mounted.has(group)) continue
          fade(node)
        }
      }
    }

    return subscribeMutations(
      document.body,
      { childList: true, subtree: true, beforePaint: true },
      onRecords,
    )
  })
}

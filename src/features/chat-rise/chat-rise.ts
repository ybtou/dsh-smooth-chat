import {
  CHAT_CALL_ID_ATTRIBUTE,
  DISCLOSURE_ROW_SELECTOR,
  FLOW_KIND_ATTRIBUTE,
  PROCESS_CONTENT_SELECTOR,
  PROCESS_GROUP_SELECTOR,
  PROCESS_ROW_SELECTOR,
  SUBCALLS_SELECTOR,
} from '@dsh-smooth-chat/contracts/dom'
import { subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { CHAT_ROLLING_ATTR, QUIET_ATTR } from '../../constants'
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
/** The fade the streaming answer's characters take; a block arriving beside them takes the same one. */
const FADE_DURATION_MS = motionMs('--dsh-claude-duration-stream-fade')
const FLOW_ROW_SELECTOR = `[${FLOW_KIND_ATTRIBUTE}]`
const CALL_ROW_SELECTOR = `[${CHAT_CALL_ID_ATTRIBUTE}]`
/**
 * 0.2.3-alpha.3 ONLY: the box that wraps the running call's single visible
 * sub-call while its row stands folded. The host rebuilds it every time that
 * call's state moves, so it is recognised here only to be kept out of the fade:
 * an arrival or a ghost per rebuild is the flicker, not a farewell.
 *
 * 0.2.3-alpha.4 dropped the box and always mounts the whole `SubCallList`; the
 * selector matches nothing there.
 */
const CURRENT_SUBCALL_SELECTOR = '[data-current-subcall]'
/**
 * A sub-call row: a call row inside another one. `parent` is the element the
 * row hangs from — its own `parentElement` while it stands, the record's target
 * once the host has unmounted it and that chain is gone.
 */
const isSubCall = (node: Element, parent: Element | null) =>
  node.matches(CALL_ROW_SELECTOR) && parent !== null && parent.closest(CALL_ROW_SELECTOR) !== null
/** On a row this module put back to leave: the arrival path leaves it alone. */
const EXIT_ATTR = 'data-dsh-claude-exit'
/** The most rows one batch may take away and still count as departures; more is a teardown. */
const EXIT_ROWS_LIMIT = 4

/** The group root's own key, written by ChatGroupSeat in every version this serves. */
const GROUP_KEY_ATTRIBUTE = 'data-chat-group-key'
/** The turn number on the turn-process wrapper: the fallback identity of a group. */
const TURN_PROCESS_ATTRIBUTE = 'data-turn-process'

/**
 * A block the host adds to a process group that already stands fades in: the
 * rows of the group's body, and the block a tool call brings into its own row.
 * Both take the streaming fade, so a row and the text beside it arrive alike.
 *
 * And a block the host takes away fades out. `ToolCallTree` renders a call's
 * sub-calls only while the call has them, so a finished call's rows leave by
 * being unmounted: by the time the observer hears of it there is nothing left to
 * animate. The row goes back where it was for the length of the fade and leaves
 * by fading while its height closes, so the rows below it do not jump when it is
 * finally taken away.
 */
export function install(): () => void {
  return keepMotionEngine(null, () => {
    /**
     * What this engine saw, for the debug panel (#smooth-chat-profile) and for
     * a console read: a fade that never runs is otherwise invisible — the row
     * simply appears. Each key counts one event; `skipped` says which guard
     * turned an arrival or a departure away.
     */
    const tally = {
      batches: 0,
      arrived: 0,
      departed: 0,
      faded: 0,
      exited: 0,
      skipped: {} as Record<string, number>,
    }
    ;(globalThis as { __dshSmoothChatRise?: typeof tally }).__dshSmoothChatRise = tally
    const skip = (why: string) => { tally.skipped[why] = (tally.skipped[why] ?? 0) + 1 }
    /** Blocks already faded: a host that re-renders one in place must not fade it again. */
    const faded = new WeakSet<Element>()
    /** Rows this module put back to leave; a re-insertion must not be read as an arrival. */
    const exiting = new WeakSet<Element>()
    /**
     * The host key a turn's process group is remembered under. The group root
     * carries it in every version this plugin serves (`data-chat-group-key`,
     * written by ChatGroupSeat); the wrapper's turn number is the fallback, and
     * null means the group cannot be recognised across a remount.
     */
    const groupKeyOf = (group: Element): string | null =>
      group.getAttribute(GROUP_KEY_ATTRIBUTE)
      ?? group.closest(`[${TURN_PROCESS_ATTRIBUTE}]`)?.getAttribute(TURN_PROCESS_ATTRIBUTE)
      ?? null
    /**
     * Groups whose whole-group mount has already been handled.
     *
     * A group mounting WITH its members fades them the first time it appears and
     * never again: the host remounts groups on a session switch, on a re-render
     * and when a page of transcript is scrolled back to, and animating those is
     * animating a transcript the reader has already read. A member arriving into
     * a group that already stands is streaming news and fades either way.
     *
     * shortcut: one short string per turn group seen on this page; upgrade if a
     *   session ever holds thousands of turns.
     */
    const seenGroups = new Set<string>()

    const fade = (node: HTMLElement) => {
      if (faded.has(node)) return
      faded.add(node)
      tally.faded += 1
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

    /** Where a removed row stood, as the record still remembers it. */
    const placeOf = (record: MutationRecord, parent: Element) => {
      const next = record.nextSibling
      if (next !== null && next.parentNode === parent) return next
      // Its next sibling left in the same batch: the row before it is the only anchor left.
      const previous = record.previousSibling
      return previous !== null && previous.parentNode === parent ? previous.nextSibling : null
    }

    /**
     * Put a removed row back for the length of its fade.
     *
     * @returns whether the fade started. A guard that turns it away says why in
     *   the tally: without that a departure the reader never sees a fade for
     *   looks exactly like one that faded.
     */
    const exit = (node: HTMLElement, parent: Element, before: Node | null): boolean => {
      if (exiting.has(node)) { skip('exit: already leaving'); return false }
      if (!parent.isConnected) { skip('exit: the place it stood in is gone'); return false }
      // A roll in flight is closing the box this row stood in; a row put back
      // there would push the closing door open again.
      if (parent.closest(`[${CHAT_ROLLING_ATTR}]`) !== null) { skip('exit: inside a box rolling shut'); return false }
      if (parent.closest(`[${EXIT_ATTR}]`) !== null) { skip('exit: inside a row already leaving'); return false }
      exiting.add(node)
      faded.add(node)
      node.setAttribute(QUIET_ATTR, '')
      node.setAttribute(EXIT_ATTR, '')
      parent.insertBefore(node, before)
      // Whether it stood somewhere hidden (a collapsed body, a closed card). An
      // attribute walk answers that without touching the layout, and this is the
      // only place the fade could read one: a `getBoundingClientRect` here is a
      // forced layout per departing row, taken right after the insertBefore that
      // dirtied it. Measured on a 400-row transcript, one batch of departures
      // cost 0.4ms with the read and 0 / 1.1 / 2.1 / 5.3ms without it for 1 / 6 /
      // 12 / 24 rows — a third of a frame at the host's own list cap, on every
      // batch that retires a sub-call list.
      if (node.closest('[hidden]') !== null) {
        node.remove()
        skip('exit: hidden where it stood')
        return false
      }
      // Opacity alone. The row's height was animated down beside it, and height
      // is a layout property: every frame of the fade re-laid out the row and
      // everything under it, so a batch of sub-rows leaving while the answer
      // streamed cost a layout pass per row per frame. Opacity is composited, so
      // the same fade costs nothing per frame, and the space the row held
      // collapses in the one step that removes it.
      const leaving = node.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: FADE_DURATION_MS, easing: 'linear', fill: 'forwards' },
      )
      // Both ends take the row out: a cancelled animation leaves the element
      // pinned at its last keyframe forever otherwise.
      const done = () => { node.remove() }
      leaving.onfinish = done
      leaving.oncancel = done
      return true
    }


    const onRecords = (records: MutationRecord[]) => {
      tally.batches += 1
      /** The process groups this batch mounted, so a member's first sight can be judged. */
      const mounted = new Set<Element>()
      const arrived: HTMLElement[] = []
      const departed: { node: HTMLElement, parent: Element, before: Node | null }[] = []
      for (const record of records) {
        // A departure: the host unmounted a row that stood in the transcript.
        if (record.removedNodes.length > 0 && record.target instanceof Element && record.target.isConnected) {
          const parent = record.target
          // A removed row no longer matches the selectors that name its parent,
          // so the row's own mark and the element it left are what tell it.
          for (const node of record.removedNodes) {
            if (!(node instanceof HTMLElement)) continue
            // A call's sub-list is opened and closed without a fade on every version
            // served. 0.2.3-alpha.3 rewrites that list often enough that a fade on it
            // reads as a layout jump and a stutter, and both hosts mount it as the
            // same `<div data-subcalls>` holding the same rows, so no shape tells
            // them apart: the swap is an instant one here.
            if (node.matches(SUBCALLS_SELECTOR) || node.matches(CURRENT_SUBCALL_SELECTOR)) continue
            if (isSubCall(node, parent)) continue
            if (!(parent.matches(PROCESS_CONTENT_SELECTOR) && node.matches(FLOW_ROW_SELECTOR))) continue
            departed.push({ node, parent, before: placeOf(record, parent) })
          }
        }
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue
          // A row this module put back is leaving, not arriving.
          if (node.closest(`[${EXIT_ATTR}]`) !== null) continue
          if (node.matches(PROCESS_GROUP_SELECTOR)) mounted.add(node)
          for (const group of node.querySelectorAll(PROCESS_GROUP_SELECTOR)) mounted.add(group)
          if (!(node instanceof HTMLElement)) continue
          // A call's sub-list takes no fade either way: alpha.3 rebuilds its box on
          // every state move of the running call, so a fade per rebuild is the
          // flicker rather than an entrance.
          if (node.matches(SUBCALLS_SELECTOR) || node.matches(CURRENT_SUBCALL_SELECTOR)) continue
          if (isSubCall(node, node.parentElement)) continue
          if (node.matches(PROCESS_ROW_SELECTOR)) {
            arrived.push(node)
            continue
          }
          if (callBlock(node) && node.closest(FLOW_ROW_SELECTOR) !== null) {
            arrived.push(node)
            continue
          }
          for (const row of node.querySelectorAll<HTMLElement>(
            `${PROCESS_ROW_SELECTOR}, ${CALL_ROW_SELECTOR}`,
          )) {
            // A row inside a box that fades as one block stays out of it: the
            // folded row's own call row would otherwise fade twice.
            if (row.closest(CURRENT_SUBCALL_SELECTOR) !== null) continue
            if (isSubCall(row, row.parentElement)) continue
            if (row.matches(PROCESS_ROW_SELECTOR)) arrived.push(row)
          }
        }
      }
      tally.arrived += arrived.length
      tally.departed += departed.length
      if (arrived.length > FADE_ROWS_LIMIT) skip('arrived over the limit')
      if (departed.length > EXIT_ROWS_LIMIT) skip('departed over the limit')
      if (arrived.length > 0 && arrived.length <= FADE_ROWS_LIMIT) {
        for (const node of arrived) {
          // A box chat-fold is rolling open fades its own body; a row inside it
          // must not fade a second time.
          if (node.closest(`[${CHAT_ROLLING_ATTR}]`) !== null) { skip('arrival inside a box rolling open'); continue }
          // A group mounting WITH its members fades them the first time it appears
          // and never again. 0.2.3-alpha.4 mounts a turn's process group and its
          // first members in one batch, so a group-mount test that refused outright
          // swallowed every thinking row and tool call of a live turn; one that
          // always allowed animated a transcript the reader had already read.
          const group = node.closest(PROCESS_GROUP_SELECTOR)
          if (group !== null && mounted.has(group)) {
            const key = groupKeyOf(group)
            if (key === null || seenGroups.has(key)) { skip('arrival in a group seen before'); continue }
            seenGroups.add(key)
          }
          fade(node)
        }
      }
      // A teardown (a session switch, a card closed whole) takes more rows than
      // one fade is worth: nothing is put back then.
      const isTeardown = departed.length > EXIT_ROWS_LIMIT
      if (departed.length > 0 && !isTeardown) {
        for (const { node, parent, before } of departed) {
          const faded = exit(node, parent, before)
          if (faded) tally.exited += 1
        }
      }
      // A group whose fade this batch skipped is still seen: the next time the
      // host mounts it, it is a transcript rather than news.
      for (const group of mounted) {
        const key = groupKeyOf(group)
        if (key !== null) seenGroups.add(key)
      }
    }

    const stopMutations = subscribeMutations(
      document.body,
      { childList: true, subtree: true, beforePaint: true },
      onRecords,
    )
    return stopMutations
  })
}

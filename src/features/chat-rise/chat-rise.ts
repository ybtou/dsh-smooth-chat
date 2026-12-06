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
/**
 * The most sub-call rows one mount can bring: the host's own list cap
 * (`SUB_CALL_LIST_LIMIT = 24` in ToolCallTree.tsx, dsh-client-ui-tool
 * 0.2.3-alpha.4, which renders `subCalls.slice(0, limit)`). Both ceilings below
 * are this number, because a limit under it turns the biggest case into no fade
 * at all: the whole batch is skipped as 'over the limit'.
 *
 * Before 0.2.3-alpha.3 the folded row showed one sub-call at a time, so twelve was
 * generous. From alpha.3 on, a folded call can mount the whole list at once.
 */
const HOST_SUB_CALL_LIST_LIMIT = 24
/** The fade ceiling for sub-call rows: one host mount, no more. */
const SUBTOOL_FADE_LIMIT = HOST_SUB_CALL_LIST_LIMIT
/** The fade the streaming answer's characters take; a block arriving beside them takes the same one. */
const FADE_DURATION_MS = motionMs('--dsh-claude-duration-stream-fade')
const FLOW_ROW_SELECTOR = `[${FLOW_KIND_ATTRIBUTE}]`
const CALL_ROW_SELECTOR = `[${CHAT_CALL_ID_ATTRIBUTE}]`
/**
 * 0.2.3-alpha.3 ONLY: the one sub-call a running program call shows while its
 * row stands folded, the last sub-call still at work, drawn inert. Expanding the
 * row takes it away and mounts the whole list in its place, so this row both
 * arrives and leaves on its own.
 *
 * 0.2.3-alpha.4 removed this box and always mounts the whole `SubCallList`, so the
 * selector matches nothing there: one failed match per node, and the path stays
 * for the alpha.3 host rather than being deleted.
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
/** The departure ceiling for sub-call rows: the host's own list cap. */
const SUBTOOL_EXIT_LIMIT = 24
/** How far a leaving sub-row rises on its way out, in pixels. */
const EXIT_RISE_PX = 12
/** The most ghosts the page may hold at once: a hidden tab does not retire them. */
const GHOST_LIMIT = 8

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
      subArrived: 0,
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
     * Whether a leaving sub-row may fade. A sub-row is only taken out of the host's
     * hands where the host wraps its running call in a box of its own
     * (`[data-current-subcall]`, 0.2.3-alpha.3). That shape is what tells the hosts
     * apart: alpha.4 dropped the box and rewrites a call's sub-list differently, and
     * no version number is read anywhere in this package. Armed on first sight, so a
     * host that never shows the box never pays for the path.
     */
    let subExitArmed = false
    /**
     * Ghosts still on the page, oldest first.
     *
     * Their removal rides an animation's `finished` and a timer, and a hidden tab
     * advances neither: timers there are throttled to a second, then to a minute,
     * so a background stream would leave one clone per departing row. The set is
     * what bounds that — past the limit the oldest goes, and hiding the page drops
     * them all.
     */
    const liveGhosts = new Set<HTMLElement>()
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

    /**
     * Let a departing sub-row rise and fade on a layer of its own.
     *
     * A sub-row is not put back into the column. The host has already taken it out,
     * and putting it back holds open a space that collapses again when the fade ends
     * — the layout jump this path exists to avoid. The ghost is `position: fixed`,
     * so it takes part in no layout at all, and the only properties animated are
     * `transform` and `opacity`, both composited.
     *
     * The position comes from a sibling that is still standing: the removed row
     * cannot be measured (it is out of the tree, so its rect is empty), but the row
     * that now holds its place can. One read per departure, on a path the alpha.3
     * shape arms only when a call's sub-list is rewritten.
     *
     * @returns whether the fade started.
     */
    const exitSub = (node: HTMLElement, parent: Element, before: Node | null): boolean => {
      if (exiting.has(node)) { skip('exitSub: already leaving'); return false }
      if (!parent.isConnected) { skip('exitSub: the place it stood in is gone'); return false }
      // A box rolling shut is closing over this row; a ghost would outlive it.
      if (parent.closest(`[${CHAT_ROLLING_ATTR}]`) !== null) { skip('exitSub: inside a box rolling shut'); return false }
      // The sibling that took the row's place. A text node left as the marker (JSX
      // writes one for a space between elements) is stepped over to the element
      // beside it, or the ghost would stand at the list's end instead of here.
      let marker: Element | null = before instanceof Element ? before : null
      for (let node = marker === null ? before : null; node !== null; node = node.nextSibling) {
        if (node instanceof Element) { marker = node; break }
      }
      const after = marker !== null && marker.isConnected ? marker : null
      const anchor = after ?? parent.lastElementChild
      if (anchor === null || !anchor.isConnected) { skip('exitSub: no sibling to stand on'); return false }
      const boxRect = parent.getBoundingClientRect()
      if (boxRect.width <= 0) { skip('exitSub: nothing to draw'); return false }
      const anchorRect = anchor.getBoundingClientRect()
      // Only a row that was on screen gets a ghost. A row that left while out of
      // view (scrolled past, or the whole block replaced) has nowhere to fade from:
      // placed by numbers taken from an off-screen anchor it lands at the top of the
      // window and slides further up, which is the flicker this guard stops.
      // Two placements, and they need different transforms. Above the row that
      // took its place: the ghost's bottom edge is that row's top, which is what
      // `translateY(-100%)` does. Below the last row it followed: the ghost's top
      // edge is that row's bottom, so it must NOT be shifted up — shifting it
      // would draw the ghost over the row still standing there.
      const above = after !== null
      const top = above ? anchorRect.top : anchorRect.bottom
      if (top < 0 || top > window.innerHeight) { skip('exitSub: the row left off screen'); return false }
      const ghost = node.cloneNode(true) as HTMLElement
      ghost.setAttribute(EXIT_ATTR, '')
      ghost.setAttribute(QUIET_ATTR, '')
      ghost.setAttribute('aria-hidden', 'true')
      ghost.style.cssText = [
        'position:fixed',
        `left:${boxRect.left}px`,
        `width:${boxRect.width}px`,
        // Its own height places its top edge, through `translateY(-100%)` in the
        // keyframes: a height measured after the append would be a forced layout of
        // the whole page for every departing row, inside the host's own commit.
        `top:${top}px`,
        'margin:0',
        'pointer-events:none',
      ].join(';')
      if (liveGhosts.size >= GHOST_LIMIT) {
        const oldest = liveGhosts.values().next().value
        if (oldest !== undefined) {
          liveGhosts.delete(oldest)
          oldest.remove()
        }
      }
      document.body.append(ghost)
      liveGhosts.add(ghost)
      const start = above ? 'translateY(-100%)' : 'translateY(0px)'
      const end = above ? `translateY(calc(-100% - ${EXIT_RISE_PX}px))` : `translateY(-${EXIT_RISE_PX}px)`
      const leaving = ghost.animate(
        [{ transform: start, opacity: 1 }, { transform: end, opacity: 0 }],
        { duration: FADE_DURATION_MS, easing: 'linear', fill: 'forwards' },
      )
      // Both ends take the ghost out: a cancelled animation would otherwise leave
      // it pinned on the page forever. The timer is the backstop for a document
      // that is not painting — a hidden tab holds the animation's clock, and the
      // ghost must not outlive the wait. Removing twice is harmless.
      const done = () => {
        liveGhosts.delete(ghost)
        ghost.remove()
      }
      void leaving.finished.then(done, done)
      window.setTimeout(done, FADE_DURATION_MS + 200)
      return true
    }


    const onRecords = (records: MutationRecord[]) => {
      tally.batches += 1
      /** The process groups this batch mounted, so a member's first sight can be judged. */
      const mounted = new Set<Element>()
      const arrived: HTMLElement[] = []
      const subArrived: HTMLElement[] = []
      const departed: { node: HTMLElement, parent: Element, before: Node | null, sub: boolean }[] = []
      for (const record of records) {
        // A departure: the host unmounted a row that stood in the transcript.
        if (record.removedNodes.length > 0 && record.target instanceof Element && record.target.isConnected) {
          const parent = record.target
          // A removed row no longer matches the selectors that name its parent,
          // so the row's own mark and the element it left are what tell it.
          for (const node of record.removedNodes) {
            if (!(node instanceof HTMLElement)) continue
            // A sub-call row is left exactly where the host unmounted it. Putting one
            // back to fade it out costs a height close per row, and 0.2.3-alpha.3
            // rewrites a call's sub-list often enough that the two read as a layout jump
            // and a stutter. Both hosts mount that list as the same `<div data-subcalls>`
            // holding the same rows, so no DOM shape tells them apart: this stands for
            // every version served, and the arrival fade is untouched.
            const folded = node.matches(CURRENT_SUBCALL_SELECTOR)
              || (node.querySelector(CALL_ROW_SELECTOR) !== null && parent.closest(CALL_ROW_SELECTOR) !== null)
            const sub = folded || isSubCall(node, parent)
            // A sub-row leaves as a ghost on its own layer (exitSub): it is not put
            // back into the column, so nothing below it moves until the host's own
            // removal already moved them. Only the host that boxes its running call
            // takes this path — the shape arms it.
            if (node.matches(SUBCALLS_SELECTOR)) continue
            // `[data-current-subcall]` is not a row that retired: it is the box
            // alpha.3 wraps the RUNNING call in, and the host rebuilds it every time
            // that call's state moves. Fading it would put a ghost on the page for
            // every re-render, which is the flicker, not a farewell.
            if (node.matches(CURRENT_SUBCALL_SELECTOR)) continue
            if (sub && subExitArmed) {
              departed.push({ node, parent, before: placeOf(record, parent), sub: true })
              continue
            }
            if (sub) continue
            if (!(parent.matches(PROCESS_CONTENT_SELECTOR) && node.matches(FLOW_ROW_SELECTOR))) continue
            departed.push({ node, parent, before: placeOf(record, parent), sub: false })
          }
        }
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue
          // A row this module put back is leaving, not arriving.
          if (node.closest(`[${EXIT_ATTR}]`) !== null) continue
          if (node.matches(PROCESS_GROUP_SELECTOR)) mounted.add(node)
          for (const group of node.querySelectorAll(PROCESS_GROUP_SELECTOR)) mounted.add(group)
          // The folded row arrives as one box holding a call row: fading the box
          // is the whole of it, and the row inside must not fade a second time.
          // It usually arrives inside the call row the host mounts with it, so
          // the boxes under an added node are looked for as well as the node.
          for (const box of node.querySelectorAll<HTMLElement>(CURRENT_SUBCALL_SELECTOR)) {
            subArrived.push(box)
            subExitArmed = true
          }
          if (!(node instanceof HTMLElement)) continue
          if (node.matches(CURRENT_SUBCALL_SELECTOR)) {
            subArrived.push(node)
            subExitArmed = true
            continue
          }
          if (isSubCall(node, node.parentElement)) {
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
            `${PROCESS_ROW_SELECTOR}, ${CALL_ROW_SELECTOR}`,
          )) {
            // A row inside a box that fades as one block stays out of it: the
            // folded row's own call row would otherwise fade twice.
            if (row.closest(CURRENT_SUBCALL_SELECTOR) !== null) continue
            if (isSubCall(row, row.parentElement)) subArrived.push(row)
            else if (row.matches(PROCESS_ROW_SELECTOR)) arrived.push(row)
          }
        }
      }
      tally.arrived += arrived.length
      tally.subArrived += subArrived.length
      tally.departed += departed.length
      if (arrived.length > FADE_ROWS_LIMIT) skip('arrived over the limit')
      if (subArrived.length > SUBTOOL_FADE_LIMIT) skip('sub-rows over the limit')
      const subDeparted = departed.filter(item => item.sub).length
      const rowsDeparted = departed.length - subDeparted
      if (rowsDeparted > EXIT_ROWS_LIMIT) skip('departed over the limit')
      if (subDeparted > SUBTOOL_EXIT_LIMIT) skip('sub-rows departed over the limit')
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
          // A container faded as a callBlock would also wrap subtool rows; let
          // the children fade on their own instead of stacking two opacities.
          if (subArrived.length > 0 && subArrived.some(row => node.contains(row))) { skip('arrival wraps sub-rows'); continue }
          fade(node)
        }
      }
      if (subArrived.length > 0 && subArrived.length <= SUBTOOL_FADE_LIMIT) {
        for (const node of subArrived) {
          if (node.closest(`[${CHAT_ROLLING_ATTR}]`) !== null) { skip('sub-row inside a box rolling open'); continue }
          fade(node)
        }
      }
      // A teardown (a session switch, a card closed whole) takes more rows than
      // one fade is worth: nothing is put back then.
      const isTeardown = rowsDeparted > EXIT_ROWS_LIMIT || subDeparted > SUBTOOL_EXIT_LIMIT
      if (departed.length > 0 && !isTeardown) {
        for (const { node, parent, before, sub } of departed) {
          const faded = sub ? exitSub(node, parent, before) : exit(node, parent, before)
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

    // A hidden page advances neither an animation's clock nor its timers, so the
    // ghosts it was holding would sit there until it is shown again. Dropping them
    // on the way out costs nothing: they are the rows the host already removed.
    const onHidden = () => {
      if (document.visibilityState !== 'hidden') return
      for (const ghost of liveGhosts) ghost.remove()
      liveGhosts.clear()
    }
    document.addEventListener('visibilitychange', onHidden)
    const stopMutations = subscribeMutations(
      document.body,
      { childList: true, subtree: true, beforePaint: true },
      onRecords,
    )
    return () => {
      document.removeEventListener('visibilitychange', onHidden)
      for (const ghost of liveGhosts) ghost.remove()
      liveGhosts.clear()
      stopMutations()
    }
  })
}

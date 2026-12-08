import { subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { motionReduced, systemPrefersReducedMotion } from '../../core/motion'
import { foldBeginHeightClip } from './glide/clip'
import { markChatFoldBusy } from './glide/busy'
import { foldHeightCapped, foldRollDuration, foldVisibleReach } from './glide/geometry'
import { foldRollKeys } from './glide/keys'
import { openWhenShaped } from './glide/shape'
import { requestFrame } from '@dsh-smooth-chat/engine/frame'
import { foldControlAt, foldControlAtBottom, foldExpandedBody, foldProcessBody } from './glide/targets'
import { foldConfirmCollapsed, foldKeepBusy, foldSettleAfter, foldWatchReader } from './glide/wait'
import type { FoldWatch } from './glide/wait'
import { beginChatFoldToggle, chatFoldPressReading, endChatFoldToggle, isChatFoldToggle } from '../../shared/fold-toggle'
import { CHAT_FLOW_SELECTOR, CHAT_MOTION_SCOPE_SELECTOR, FOLD_SKIPPED_CONTROL_SELECTOR, PROCESS_EXPANDED_MODE_ATTRIBUTE, PROCESS_GROUP_SELECTOR, ROW_PHASE_ATTRIBUTE, RUNNING_STATE, THINK_ROW_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { joinScrollOwner } from '@dsh-smooth-chat/engine/scroll-owner'
import { inPageBox, inPagePixels } from '../../shared/page-zoom'

/** Margin past the roll's own duration for the backstop that unlocks the click. */
const FOLD_ROLL_BACKSTOP_MS = 200

/** Popup controls (menus, dialogs, lists): they open no folding body, so the whole module skips them. */
const FOLD_POPUP_SELECTOR = '[aria-haspopup]'

/** An intent older than this is no longer trustworthy (no layout change followed, or it came from elsewhere). */
const FOLD_INTENT_TTL_MS = 500

/** Run one roll and report the duration the busy window and the click's backstop are sized from. */
function foldRoll(target: HTMLElement, from: number, to: number, reach = () => foldVisibleReach(target)) {
  const visible = reach()
  const duration = foldRollDuration(visible)
  markChatFoldBusy(duration)
  const roll = target.animate(foldRollKeys(target, from, to, visible), { duration, easing: 'linear', fill: 'both' })
  return { roll, duration }
}

/**
 * Fade a fold's body in or out alongside its height roll. The height roll runs
 * on the roll target (a group's root, or a DisclosureRow's body); the opacity
 * runs on the body itself so a group's header stays visible. `backwards` keeps
 * an opening body at zero opacity before its first paint (no flash), `forwards`
 * keeps a closing body gone until React unmounts it.
 */
function foldBodyFade(body: HTMLElement, opening: boolean, duration: number): Animation {
  return body.animate(
    [{ opacity: opening ? 0 : 1 }, { opacity: opening ? 1 : 0 }],
    { duration, easing: 'linear', fill: opening ? 'backwards' : 'forwards' },
  )
}

/* DisclosureRow unmounts on close, so closing intercepts the click, animates the real body, then
   replays the click; opening animates after React inserts it. Process groups animate their root
   because resizing their scrolled body triggers host follow. Only reader clicks create intent. */
export function installChatFoldGlide() {
  /** The opening direction's intent, waiting for React to insert the body. */
  let glideIntent: {
    control: HTMLElement
    groupBody: HTMLElement | null
    groupRoot: HTMLElement | null
    collapsedHeight: number
    watch: FoldWatch
    takenAt: number
  } | null = null
  /** A collapse is rolling: while it does, no new fold starts, so two folds cannot pile up. */
  let glideShutting = false
  /**
   * The click that arrived while a collapse was rolling. It is replayed once
   * the roll settles, so a quick second fold is delayed by the animation
   * instead of being dropped.
   */
  let queuedPress: Element | null = null
  /** The intercepted click is being replayed to React, and that one must not be intercepted again. */
  let glideReplaying = false
  /** These waits write scroll or click host controls; teardown and a new fold must cancel them. */
  let stopBusyWatch: (() => void) | null = null
  let stopSettleWait: (() => void) | null = null
  let stopConfirmWait: (() => void) | null = null
  /** The frame an opening body is being measured in; a new fold or the teardown drops it. */
  let cancelShaping: (() => void) | null = null

  /** Replace one of the waits above with the next one. */
  function replaceWait(current: (() => void) | null, next: () => void) {
    if (current !== null) current()
    return next
  }

  // This plugin's answer is always "animate" (core/motion.ts); the gate stays so
  // the road that hands the fold back to the host is still one call away.
  const reduceMotion = () => motionReduced()

  /** Replayed automatic presses must remain marked after the original toggle scope has ended. */
  const replay = (control: HTMLElement, own: boolean) => {
    glideShutting = false
    glideReplaying = true
    if (own) beginChatFoldToggle()
    try {
      control.click()
    } finally {
      if (own) endChatFoldToggle()
      glideReplaying = false
    }
    flushQueued()
  }

  /** Press the click held during a roll, once that roll has let go. */
  function flushQueued() {
    const target = queuedPress
    queuedPress = null
    if (!(target instanceof HTMLElement) || !target.isConnected) return
    if (glideShutting) {
      queuedPress = target
      return
    }
    target.click()
  }

  /**
   * Roll the held element out to the height its content turned out to have.
   *
   * @param target - the element the caller is already holding at `from`.
   * @param from - the height the roll starts from.
   * @param body - the element whose opacity rides the roll.
   * @param release - takes the caller's hold off; called when the roll ends.
   * @param height - the content's height, as the wait measured it.
   * @param reach - how much of the element the viewport shows, read before the hold.
   * @returns the roll, or null when there is nothing to open.
   */
  const rollOpen = (target: HTMLElement, from: number, body: HTMLElement, release: () => void, height: number, reach: number) => {
    if (height <= from) return null
    // The ancestors are the boxes this roll is growing, and until it ends they
    // still clip the body to the header's own height: measuring the reach through
    // them would count the whole body as offscreen. The viewport is the bound.
    // The reach was read before the hold went on: the held box is `from` tall and
    // would report a reach of nothing, squeezing the whole movement into a tenth.
    const { roll: growing, duration } = foldRoll(target, from, height, () => reach)
    // The body content fades in together with the height roll, so a tool card's
    // nested rows do not snap in while the frame grows. `backwards` keeps it at
    // zero opacity before its first paint (no flash) until the roll resumes.
    const fade = foldBodyFade(body, true, duration)
    // This roll is created in the same frame the host lays the inserted body out
    // in, and that work can hold the main thread for a hundred milliseconds or
    // more: a running roll would paint its first visible frame already that far
    // in, and the reader would see the body appear rather than grow. Stopped and
    // rewound in this very task, it keeps no clock while that work runs — the
    // rewind has to land here, since a later one would only undo part of a wait
    // that has already been spent.
    growing.pause()
    growing.currentTime = 0
    fade.pause()
    fade.currentTime = 0
    // Resume from the first keyframe, inside the write of a frame this roll can
    // paint in. A frame lost between this write and the next paint still counts
    // against the roll — the timeline does not wait — which is why a short
    // stretch is given a longer duration than its distance alone would.
    const startRoll = () => {
      if (growing.playState !== 'paused') return
      // The rewind lands only across a frame: an animation played in the same
      // task as its seek restores the clock that seek was meant to take back,
      // and paints its first visible frame already mid-stretch.
      growing.currentTime = 0
      fade.currentTime = 0
      requestFrame({ write: playRoll })
    }
    const playRoll = () => {
      if (growing.playState !== 'paused') return
      growing.play()
      fade.play()
    }
    // Held on its first keyframe until the next frame's write, so the first frame the roll
    // paints is the one it was meant to start from.
    requestFrame({ write: startRoll })
    // A page that stops painting (a hidden tab) postpones that frame; the clip
    // this roll installed must not outlive the wait.
    window.setTimeout(startRoll, FOLD_ROLL_BACKSTOP_MS)
    stopBusyWatch = replaceWait(stopBusyWatch, foldKeepBusy(growing))
    growing.onfinish = () => {
      growing.cancel()
      fade.cancel()
      release()
    }
    return growing
  }

  /** Whether the reader is at the session's end: as the scan behind this press read it, or read now. */
  const atBottomFor = (control: Element) => chatFoldPressReading()?.atBottom ?? foldControlAtBottom(control)

  /** Shrink the still-mounted element before replaying the click so React removes no visible height. */
  const rollShut = (fold: { target: HTMLElement, floor: number, collapsed: () => boolean, control: HTMLElement, own: boolean, watch: FoldWatch }) => {
    // A press this feature's own scan made carries the height its read phase took.
    const height = chatFoldPressReading()?.heights.get(fold.target) ?? inPagePixels(fold.target.getBoundingClientRect().height)
    // Nothing left to take away: the host's own collapse is the whole movement.
    if (height <= fold.floor) {
      replay(fold.control, fold.own)
      stopSettleWait = replaceWait(stopSettleWait, foldSettleAfter(fold.watch))
      return
    }
    const restore = foldBeginHeightClip(fold.target)
    const { roll: shrinking, duration } = foldRoll(fold.target, height, fold.floor)
    // The body content fades out together with the height roll, so a tool card's
    // nested rows do not vanish mid-shrink while the frame closes around them.
    // `forwards` keeps it gone through the click replay and React's unmount.
    const shutBody = foldExpandedBody(fold.control)
    const shutFade = shutBody === null ? null : foldBodyFade(shutBody, false, duration)
    stopBusyWatch = replaceWait(stopBusyWatch, foldKeepBusy(shrinking))
    // A backstop: if onfinish never arrives for any reason, the click must not stay locked.
    const release = window.setTimeout(() => {
      glideShutting = false
      flushQueued()
    }, duration + FOLD_ROLL_BACKSTOP_MS)
    shrinking.onfinish = () => {
      window.clearTimeout(release)
      replay(fold.control, fold.own)
      // The DOM should have collapsed by now; if it has not, the animation
      // cannot be withdrawn — see foldConfirmCollapsed.
      stopConfirmWait = replaceWait(stopConfirmWait, foldConfirmCollapsed(fold.collapsed, () => {
        shrinking.cancel()
        if (shutFade !== null) shutFade.cancel()
        restore()
      }))
      stopSettleWait = replaceWait(stopSettleWait, foldSettleAfter(fold.watch))
    }
  }

  /**
   * React inserted a body the intent was waiting for: open it once it has taken
   * shape (glide/shape.ts). A row that is streaming never comes to rest, so
   * its body is opened from what it holds now.
   */
  const openBody = (watch: FoldWatch, target: HTMLElement, from: number, body: HTMLElement) => {
    const streaming = target.closest(`[${ROW_PHASE_ATTRIBUTE}="${RUNNING_STATE}"]`) !== null
    cancelShaping?.()
    // Ceilinged by the host: the height is the host's to move, and a roll to the
    // content's own height would be undone right after it ends. Read on the box
    // as the host laid it out, before anything here holds it down.
    if (foldHeightCapped(target)) return
    // What the roll's first tenth is spent on, read while the box still stands.
    const reach = foldVisibleReach(target, false)
    // Hold the door shut from this frame. React inserted the body at its full
    // height, and the rows below it are already pushed down by that much: left
    // standing for the frames the wait takes, they sit there, and when the roll
    // starts from `from` they jump back and then travel down again — the hop a
    // reader reports as the content below an expanding row jumping. The hold is
    // the roll's own first keyframe, applied before the first paint.
    const restore = foldBeginHeightClip(target)
    target.style.height = `${from}px`
    // A border-box height cannot take the target's own padding away, so the hold
    // would still stand a few pixels tall — and the roll, whose keyframes animate
    // that padding from nought, would then start below where the hold stood. Both
    // ends of the hold take it with them.
    const paddingTop = target.style.paddingTop
    const paddingBottom = target.style.paddingBottom
    target.style.paddingTop = '0px'
    target.style.paddingBottom = '0px'
    const release = () => {
      target.style.height = ''
      target.style.paddingTop = paddingTop
      target.style.paddingBottom = paddingBottom
      restore()
    }
    const stop = openWhenShaped(target, from, !streaming, (contentHeight) => {
      cancelShaping = null
      const roll = rollOpen(target, from, body, release, contentHeight, reach)
      // No roll takes the hold over: the door has to be let go of here, or it
      // stays shut for good.
      if (roll === null) release()
      stopSettleWait = replaceWait(stopSettleWait, foldSettleAfter(watch, roll))
    })
    cancelShaping = () => {
      stop()
      release()
    }
  }

  /** React inserted the body the intent was waiting for (or this intent is dead). */
  const flush = () => {
    const current = glideIntent
    glideIntent = null
    if (current === null) return
    const watch = current.watch
    // Nothing to animate on this road.
    if (Date.now() - current.takenAt > FOLD_INTENT_TTL_MS || reduceMotion()) return
    // A process group: the root is pressed, not the body — the body carries
    // its own scrollbar and the host's follow is watching it.
    if (current.groupRoot !== null && current.groupBody !== null) {
      if (current.groupBody.hasAttribute('hidden')) return
      openBody(watch, current.groupRoot, current.collapsedHeight, current.groupBody)
      return
    }
    const body = foldExpandedBody(current.control)
    if (body === null) return
    // A DisclosureRow: the body is a plain block, and pressing its height is
    // "show as much as it has pulled down".
    openBody(watch, body, 0, body)
  }

  const onClick = (event: MouseEvent) => {
    // The replay itself goes straight through to React.
    if (glideReplaying) return
    const target = event.target
    if (!(target instanceof Element)) return
    // This feature's own automatic folding dispatches real clicks down this
    // very capture path. A thinking row should roll just like the reader's own
    // click: opened and closed instantly by it, its content would appear and
    // vanish with a snap, while a tool row — only ever opened by a click —
    // always had a door. A process group is not in that list: one scan can
    // toggle several groups, and the collapse is exclusive (glideShutting), so
    // a second click arriving together would be swallowed and that group would
    // never get its turn.
    if (isChatFoldToggle() && target.closest(THINK_ROW_SELECTOR) === null) return
    // Only the chat area is taken over. aria-expanded is used page-wide — the
    // model picker, the settings dropdowns, the sidebar's rows, the task panel
    // — and their opening has nothing to do with the chat flow's movement;
    // taking them over would squash menus and delay a click by 200 ms.
    if (target.closest(CHAT_FLOW_SELECTOR) === null) return
    // A popup opens no folding body: menus and dialogs must not move the chat flow.
    if (target.closest(FOLD_POPUP_SELECTOR) !== null) return
    // A collapse is rolling: the click waits for it instead of being dropped,
    // so a quick second fold lands one animation later.
    if (glideShutting) {
      queuedPress = target
      event.stopPropagation()
      event.preventDefault()
      return
    }
    // The previous opening direction's wait is void, and so is the frame its
    // body was still being measured in.
    glideIntent = null
    cancelShaping?.()
    cancelShaping = null
    const control = foldControlAt(target)
    if (control === null) return
    // A turn's header and its trigger notice are skipped whole: what they open
    // is a whole turn's content, neither road suits it, and the host's own
    // instant toggle is steadier there.
    if (control.closest(FOLD_SKIPPED_CONTROL_SELECTOR) !== null) return
    // A group's header controls its body, a member row does not — see foldProcessBody.
    const groupBody = foldProcessBody(control)
    // The expanded tier keeps its header inside a shell that is hidden to the
    // layout: pressing it changes state nobody sees, and a roll on it would
    // move a box the reader is not looking at. A member row of that tier is a
    // disclosure in plain sight, so it rolls like any other row.
    if (groupBody !== null && control.closest(`[${PROCESS_EXPANDED_MODE_ATTRIBUTE}]`) !== null) return
    const groupParent = groupBody === null ? null : groupBody.parentElement
    const groupRoot = groupParent === null ? null : groupParent.closest<HTMLElement>(PROCESS_GROUP_SELECTOR)
    const body = groupBody !== null ? groupBody : foldExpandedBody(control)
    // The opening direction: wait for React to insert the body and animate in
    // the observer callback. The starting height is measured on this side —
    // the group root is collapsed right now, and that is the stretch the door
    // will pull out.
    if (body === null || body.hasAttribute('hidden')) {
      glideIntent = {
        control,
        groupBody,
        groupRoot,
        collapsedHeight: groupRoot === null ? 0 : inPagePixels(groupRoot.getBoundingClientRect().height),
        watch: foldWatchReader(atBottomFor(control)),
        takenAt: Date.now(),
      }
      return
    }
    if (reduceMotion()) return
    // Inside its motion scope the host rolls a group's body shut on its own
    // clock, from the body's full height: a door pressed first would spring back
    // open when that roll starts.
    if (groupBody !== null && groupBody.closest(CHAT_MOTION_SCOPE_SELECTOR) !== null && !systemPrefersReducedMotion()) return
    // The closing direction: intercept the click, let the element roll up, and
    // hand the click back when it is done.
    event.stopPropagation()
    event.preventDefault()
    glideShutting = true
    const watch = foldWatchReader(atBottomFor(control))
    const collapsed = groupBody !== null
      ? () => groupBody.hasAttribute('hidden')
      : () => !body.isConnected
    rollShut({
      target: groupRoot !== null ? groupRoot : body,
      // A group root stops at the header's own stretch: once the body is
      // folded away, that is what the root's height comes to. The body's top
      // margin leaves with it (fold.css).
      floor: groupRoot === null
        ? 0
        : Math.max(0, inPageBox(groupRoot.getBoundingClientRect()).height - inPageBox(body.getBoundingClientRect()).height - parseFloat(getComputedStyle(body).marginTop)),
      collapsed,
      control,
      own: isChatFoldToggle(),
      watch,
    })
  }

  const leaveOwner = joinScrollOwner()
  document.addEventListener('click', onClick, true)
  // hidden is watched too: a process group folds with
  // setAttribute('hidden', 'until-found'), an attribute change alone, which
  // a child-list subscription never hears. Elsewhere a hidden flip usually
  // arrives with no intent pending and returns at once.
  const stopMutations = subscribeMutations(document.body, { childList: true, subtree: true, attributeFilter: ['hidden'] }, flush)

  return () => {
    document.removeEventListener('click', onClick, true)
    stopMutations()
    // The waits go before the intent does: each of them ends by writing the
    // scroll position or pressing the host's button.
    if (stopBusyWatch !== null) stopBusyWatch()
    stopBusyWatch = null
    if (stopSettleWait !== null) stopSettleWait()
    stopSettleWait = null
    if (stopConfirmWait !== null) stopConfirmWait()
    stopConfirmWait = null
    cancelShaping?.()
    cancelShaping = null
    glideIntent = null
    queuedPress = null
    leaveOwner()
  }
}

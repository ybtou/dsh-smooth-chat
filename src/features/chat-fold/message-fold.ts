/** Fold the reader's own long messages: a cap, a fade, and a toggle that says which way it goes. */

import { observeMatches, observeSizeGroup, subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { requestFrame } from '@dsh-smooth-chat/engine/frame'
import { CHAT_READER_MESSAGE_ROW_SELECTOR, MESSAGE_BUBBLE_SELECTOR, SUBMISSION_ECHO_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { buildElement, setAttributeIfChanged } from '../../engine/dom'
import { conversationColumn, userBubble } from '../../engine/chat-dom'

/*
 * A pasted prompt is a bubble the height of a screen. This folds it: the bubble
 * is capped and faded while the reader has not asked for the whole of it, and a
 * toggle under it says `展开全文` or `收起`.
 *
 * The cap and the fade are the stylesheet's (`--dsh-claude-message-fold-cap`,
 * `--dsh-claude-message-fold-fade`), so the height this module compares against
 * and the height the reader sees come from one place. The toggle is the skin's
 * own button, standing after the bubble inside the host's message stack: React
 * owns that container, so a pass puts it back whenever the host clears it.
 *
 * Ported from dsh-claude-style's chat-fold/message-fold.ts (MIT, see NOTICE.md),
 * adapting two things: the copy is inline Chinese (this plugin has no i18n
 * layer), and the pass drives itself from the frame engine rather than from a
 * scheduler the plugin does not have.
 */

/** On a bubble this feature capped; the stylesheet reads it. */
const MESSAGE_FOLD_ATTR = 'data-dsh-claude-message-fold'
/** The toggle the skin draws under a foldable message. */
const TOGGLE_CLASS = 'dsh-claude-message-fold-toggle'
/** What the cap and the fade fall back to when the stylesheet's own values cannot be read. */
const FALLBACKS = { cap: 320, fade: 40 }
/** The toggle's words say what pressing it does. */
const MORE = '展开全文'
const LESS = '收起'

type FoldChoice = 'collapsed' | 'expanded'

/**
 * Draw the message fold, and keep it drawn.
 *
 * @returns the teardown.
 */
export function createMessageFold() {
  const rows = observeMatches<HTMLElement>(CHAT_READER_MESSAGE_ROW_SELECTOR, () => structureChanged())
  const markedBubbles = observeMatches<HTMLElement>(MESSAGE_BUBBLE_SELECTOR, () => structureChanged())
  /** Live bubbles sharing one size subscription; entries leave when their bubble leaves. */
  const sizeGroup = observeSizeGroup(entries => {
    for (const entry of entries) {
      const bubble = entry.target
      if (!(bubble instanceof HTMLElement)) continue
      decided.delete(bubble)
      touched.add(bubble)
    }
    if (entries.length > 0) requestPass()
  })
  const choices = new WeakMap<Element, FoldChoice>()
  const under = new WeakMap<Element, HTMLElement>()
  const owners = new WeakMap<HTMLElement, HTMLElement>()
  const bubbles = new WeakMap<Element, HTMLElement>()
  let decided = new WeakMap<Element, boolean>()
  const touched = new Set<HTMLElement>()
  let sweep = true
  let measuredWidth = -1
  let measuredColumn = -1
  let cancelFrame: (() => void) | null = null
  let queued = false
  let stopped = false

  /** Forget every height read and ask for a pass: a change of width re-wraps the words. */
  const invalidate = () => {
    decided = new WeakMap()
    sweep = true
    requestPass()
  }

  /** End one bubble's size subscription, height read and control. */
  const release = (bubble: Element) => {
    sizeGroup.delete(bubble)
    decided.delete(bubble)
    dropToggle(bubble)
  }

  /** A row the page dropped leaves its bubble behind; a detached bubble never reports a size again. */
  const prune = () => {
    for (const row of rows.all()) {
      const bubble = bubbles.get(row)
      if (bubble !== undefined && !bubble.isConnected) release(bubble)
    }
  }

  /** A structural change needs a full pass. */
  const structureChanged = () => {
    prune()
    requestPass()
  }

  /** The width the messages are read at: the column they stand in, or the window while there is none. */
  const columnWidth = () => {
    const column = conversationColumn()
    return column === null ? window.innerWidth : column.clientWidth
  }

  /** Scrolls do not rewrap text; a clamped bubble needs this width check because its box stays capped. */
  const reposition = () => {
    if (measuredWidth === measuredColumn) return
    const first = measuredWidth === -1
    measuredWidth = measuredColumn
    if (!first) invalidate()
  }

  /** The bubble under one row, walked once per row until the host replaces it. */
  const bubbleOf = (row: Element) => {
    const held = bubbles.get(row)
    if (held !== undefined) {
      if (held.isConnected) return held
      release(held)
    }
    const bubble = userBubble(row)
    if (bubble !== null) bubbles.set(row, bubble)
    return bubble
  }

  /** Text may arrive after the row; box changes invalidate the earlier height decision. */
  const watchSize = (bubble: HTMLElement) => sizeGroup.add(bubble)

  /** Whether this bubble's content is taller than the cap; scrollHeight is what the clamp never hides. */
  const decide = (bubble: HTMLElement) => {
    const known = decided.get(bubble)
    if (known !== undefined) return known
    watchSize(bubble)
    if (measuredWidth === -1) measuredWidth = columnWidth()
    const style = getComputedStyle(bubble)
    const cap = Number.parseFloat(style.getPropertyValue('--dsh-claude-message-fold-cap')) || FALLBACKS.cap
    const fade = Number.parseFloat(style.getPropertyValue('--dsh-claude-message-fold-fade')) || FALLBACKS.fade
    const tall = bubble.scrollHeight >= cap + fade
    decided.set(bubble, tall)
    return tall
  }

  /** The skin's own toggle under one bubble, built the first time it is needed. */
  const buildToggle = (bubble: HTMLElement) => {
    const toggle = buildElement('button', TOGGLE_CLASS) as HTMLButtonElement
    toggle.type = 'button'
    owners.set(toggle, bubble)
    under.set(bubble, toggle)
    bubble.after(toggle)
    return toggle
  }

  /** Take one bubble's toggle down. */
  const dropToggle = (bubble: Element) => {
    const toggle = under.get(bubble)
    if (toggle === undefined) return
    under.delete(bubble)
    owners.delete(toggle)
    toggle.remove()
  }

  /** Bring one bubble to what its height and the reader's own choice ask for. */
  const apply = (bubble: HTMLElement, tall = decided.get(bubble) === true) => {
    const collapsed = tall && choices.get(bubble) !== 'expanded'
    if (collapsed) setAttributeIfChanged(bubble, MESSAGE_FOLD_ATTR, 'collapsed')
    else bubble.removeAttribute(MESSAGE_FOLD_ATTR)
    if (!tall) {
      dropToggle(bubble)
      return
    }
    const standing = under.get(bubble)
    const toggle = standing !== undefined && standing.isConnected ? standing : buildToggle(bubble)
    const text = collapsed ? MORE : LESS
    if (toggle.textContent !== text) toggle.textContent = text
  }

  /** Stop the press before the host's own row handlers see it. */
  const onPress = (event: Event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const toggle = target.closest('.' + TOGGLE_CLASS)
    if (!(toggle instanceof HTMLElement)) return
    const bubble = owners.get(toggle)
    if (bubble === undefined) return
    event.preventDefault()
    event.stopPropagation()
    const expanded = choices.get(bubble) === 'expanded'
    choices.set(bubble, expanded ? 'collapsed' : 'expanded')
    apply(bubble, decide(bubble))
  }

  /** Read one row and write it in the same task, for a row a pass would reach a frame too late. */
  const settleRow = (row: Element) => {
    const bubble = bubbleOf(row)
    if (bubble === null) return
    decide(bubble)
    apply(bubble)
  }

  /** The pass's read half: every bubble this batch brought, or the whole column after an invalidation. */
  const measure = () => {
    measuredColumn = columnWidth()
    if (sweep) {
      for (const row of rows.all()) {
        const bubble = bubbleOf(row)
        if (bubble !== null) decide(bubble)
      }
      return
    }
    for (const bubble of touched) if (bubble.isConnected) decide(bubble)
  }

  /** The pass's write half: querying here would force a style pass of its own. */
  const sync = () => {
    if (sweep) {
      for (const row of rows.all()) {
        const bubble = bubbles.get(row)
        if (bubble !== undefined && bubble.isConnected) apply(bubble)
      }
      sweep = false
      touched.clear()
      return
    }
    for (const bubble of touched) if (bubble.isConnected) apply(bubble)
    touched.clear()
  }

  /** Ask for one pass; a batch asks once. */
  function requestPass() {
    if (stopped || queued) return
    queued = true
    cancelFrame = requestFrame({
      read() { reposition() },
      write() {
        measure()
        sync()
        queued = false
      },
    })
  }

  /** Mark the bubble of one row the batch mounted. */
  const touch = (row: Element) => {
    const bubble = bubbleOf(row)
    if (bubble !== null) touched.add(bubble)
  }

  /** This watch is made before the send flight's, so the echo is capped before flight measures it. */
  const stopEchoWatch = subscribeMutations(document.body, { childList: true, subtree: true }, records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue
        if (node.matches(SUBMISSION_ECHO_SELECTOR)) settleRow(node)
        for (const echo of node.querySelectorAll(SUBMISSION_ECHO_SELECTOR)) settleRow(echo)
        const row = node.matches(CHAT_READER_MESSAGE_ROW_SELECTOR) ? node : node.closest(CHAT_READER_MESSAGE_ROW_SELECTOR)
        if (row !== null) touch(row)
        for (const mounted of node.querySelectorAll(CHAT_READER_MESSAGE_ROW_SELECTOR)) touch(mounted)
      }
    }
  })

  document.addEventListener('click', onPress, true)
  requestPass()

  return {
    measure,
    sync,
    reposition,
    /** A change of width re-wraps and relabels: the next pass reads every height again. */
    invalidate,
    stop() {
      stopped = true
      cancelFrame?.()
      document.removeEventListener('click', onPress, true)
      stopEchoWatch()
      for (const row of rows.all()) {
        const bubble = bubbles.get(row)
        if (bubble === undefined) continue
        bubble.removeAttribute(MESSAGE_FOLD_ATTR)
        dropToggle(bubble)
      }
      sizeGroup.stop()
      markedBubbles.release()
      rows.release()
    },
  }
}

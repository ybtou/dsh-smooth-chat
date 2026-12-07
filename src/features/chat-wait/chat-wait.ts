/** A badge beside the host's running line, shown only once the wait runs long. */

import { observeMatches } from '@dsh-smooth-chat/engine/bus'
import { CHAT_RUNNING_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { currentSessionId, findChatTarget, hostSnapshot, sessionStats } from '../../engine/host-services'
import { openTurn, overtimeMargin, waitStart } from './wait-state'

/*
 * The host draws `深度求索中，用时 N 秒` itself (RunningStatus.tsx), with its own
 * clock, whale tail and shimmer, and this feature leaves every word of it alone:
 * the host's running line is the host's. What it cannot say is whether a wait has
 * run longer than this session's own first word usually takes, because that
 * figure lives in the session's statistics, not in the DOM.
 *
 * So past that margin this appends one badge at the end of the row. Below it the
 * row is exactly as the host wrote it: nothing is hidden, nothing is replaced, and
 * the layout of the host's own line does not move.
 *
 * Ported from dsh-claude-style's chat-wait (MIT, see NOTICE.md), narrowed to the
 * one thing it can add without taking the line over: the loader, the
 * reasoning-derived phrase and the composed sentence are left out.
 *
 * shortcut: a badge only, no loader and no phrase; upgrade when the phrase
 *   reader learns Chinese, or when taking the line over is wanted again.
 */

/** On the badge this feature appends. */
const BADGE_ATTR = 'data-dsh-claude-wait'
/** How often the badge decides whether it is still needed: the line shows whole seconds. */
const CLOCK_MS = 1000

/**
 * The badge's words at one elapsed time.
 *
 * @param elapsed - milliseconds since the wait began.
 * @param overtime - this session's own margin before the wait reads as long.
 * @returns the sentence, or null while the wait is still ordinary.
 */
function badgeWords(elapsed: number, overtime: number) {
  if (elapsed <= overtime) return null
  const seconds = Math.max(1, Math.round(elapsed / 1000))
  return elapsed > overtime * 2 ? `等待偏慢 · ${seconds} 秒` : `等待偏久 · ${seconds} 秒`
}

/**
 * Append the badge to each running row whose wait has run long, and take it away
 * again when the row's turn moves on.
 *
 * @returns the teardown.
 */
export function install() {
  /** Each row carrying a badge. */
  const badges = new Map<HTMLElement, HTMLElement>()
  let timer: number | null = null
  let stopped = false

  /** How long one row has been waiting: from its turn's start, or from the stamp the host left. */
  const elapsedOf = (row: HTMLElement, started: number | null) => {
    if (started !== null) return Date.now() - started
    const since = row.dataset.since === undefined ? null : Number(row.dataset.since)
    return since === null || Number.isNaN(since) ? 0 : Date.now() - since
  }

  /** One pass: what each running row should carry, and which badges stay. */
  const sync = () => {
    if (stopped) return
    const rows = runningRows.all()
    const target = findChatTarget(currentSessionId() ?? '')
    const snapshot = hostSnapshot(target)
    const turn = snapshot === null ? undefined : openTurn(snapshot)
    const overtime = overtimeMargin(sessionStats())
    const started = turn === undefined ? null : waitStart(turn, Date.now())
    for (const row of rows) {
      const words = badgeWords(elapsedOf(row, started), overtime)
      const standing = badges.get(row)
      if (words === null) {
        if (standing !== undefined) release(row)
        continue
      }
      const badge = standing ?? draw(row)
      if (badge.textContent !== words) badge.textContent = words
    }
    for (const row of [...badges.keys()]) {
      if (row.isConnected && rows.includes(row)) continue
      release(row)
    }
  }

  /** Put one badge at the end of a row and remember it. */
  const draw = (row: HTMLElement) => {
    const badge = document.createElement('span')
    badge.setAttribute(BADGE_ATTR, '')
    badge.setAttribute('role', 'status')
    row.appendChild(badge)
    badges.set(row, badge)
    return badge
  }

  /** Take one row's badge away. */
  const release = (row: HTMLElement) => {
    const badge = badges.get(row)
    if (badge === undefined) return
    badge.remove()
    badges.delete(row)
  }

  const runningRows = observeMatches<HTMLElement>(CHAT_RUNNING_SELECTOR, () => sync())
  const tick = () => {
    sync()
    timer = window.setTimeout(tick, CLOCK_MS)
  }
  tick()

  return () => {
    stopped = true
    if (timer !== null) window.clearTimeout(timer)
    timer = null
    runningRows.release()
    for (const row of [...badges.keys()]) release(row)
  }
}

/** The process group header's own summary sentence, with each count rolling in place. */

import { observeMatches, observeSize, subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { requestFrame } from '@dsh-smooth-chat/engine/frame'
import { ASSISTANT_STEP_KIND, CHAT_GROUP_PART_ATTRIBUTE, CHAT_GROUP_PART_REASONING, FLOW_KIND_ATTRIBUTE, PROCESS_ACTIVITY_SELECTOR, PROCESS_CONTENT_SELECTOR, PROCESS_GROUP_SELECTOR, PROCESS_HEADER_LABEL_SELECTOR, SHIMMER_SELECTOR, TOOL_CALL_KIND } from '@dsh-smooth-chat/contracts/dom'
import { QUIET_ATTR } from '../../constants'
import { motionReduced } from '../../core/motion'
import { buildElement, rendered } from '../../engine/dom'
import { motionMs } from '../../shared/motion'
import { buildSweepBand, SWEEP_BAND_CLASS } from '../../shared/sweep-band'
import { inPagePixels } from '../../shared/page-zoom'

/*
 * A process group's header carries one sentence: how much thinking, output, tool
 * calls and records the group holds. The host writes it as plain text, so every
 * change is a jump — a count that moved, a figure that appeared, the wording
 * shortening as the header runs out of room.
 *
 * This draws that sentence itself, inside the header the host owns: the host's
 * own copy is hidden (`data-dsh-claude-summary-replaced`) and a summary span
 * takes its place. Each count is a box holding a hidden sizer (so the width never
 * collapses) and the digits: the one leaving travels up and out while the one
 * arriving rises into place, on the stylesheet's roll keyframes.
 *
 * Ported from dsh-claude-style's chat-fold/process-summary.ts (MIT, see
 * NOTICE.md). Two things this port leaves out: the sweep band its running
 * summary wears (the whole shimmer system is not in this plugin), and the locale
 * switch the copy keys carried — the words are inline, in Chinese, like every
 * other string here.
 *
 * shortcut: one wording (Chinese) and no sweep band; upgrade when this plugin
 *   grows an i18n layer or brings the shimmer paint back.
 */

/** The four figures, in the order the summary reads them. */
type ProcessFigure = 'thinking' | 'output' | 'tool' | 'record'
type ProcessCounts = Record<ProcessFigure, number>
/** The two wordings: the sentence, and the compact one a narrow header falls back to. */
type SummaryForm = 'full' | 'compact'

const FIGURES: readonly ProcessFigure[] = ['thinking', 'output', 'tool', 'record']

/** One figure's words in one form, the count standing where the braces are. */
const WORDS: Record<ProcessFigure, { compact: string, one: string, other: string }> = {
  thinking: { compact: '思考×{count}', one: '执行 {count} 次思考', other: '执行 {count} 次思考' },
  output: { compact: '输出×{count}', one: '输出 {count} 段文字', other: '输出 {count} 段文字' },
  tool: { compact: '工具×{count}', one: '调用 {count} 次工具', other: '调用 {count} 次工具' },
  record: { compact: '记录×{count}', one: '记录 {count} 条', other: '记录 {count} 条' },
}

/** The sentence's separator, and the compact figures' own. */
const FULL_SEPARATOR = '，'
const COMPACT_SEPARATOR = ' · '
/** On a group root while its header shows the summary; the stylesheet hides the host's words under it. */
const SUMMARY_ATTR = 'data-dsh-claude-summary'
/** On host header copy the summary stands in for. */
const REPLACED_ATTR = 'data-dsh-claude-summary-replaced'
/** On the summary while the group's section still runs. */
const RUNNING_ATTR = 'data-dsh-claude-summary-running'
/** On the summary: the wording it stands in. */
const FORM_ATTR = 'data-dsh-claude-summary-form'
/** On a rolling digit: `enter` rises into place, `exit` leaves upward, `settled` stands. */
const ROLL_ATTR = 'data-dsh-claude-roll'
/** How long a digit takes to roll, as the stylesheet's animations run it. */
const ROLL_MS = motionMs('--dsh-claude-duration-roll')
const SUMMARY_CLASS = 'dsh-claude-process-summary'
/** The hidden span holding the sentence, whose natural width tells whether the header has room for it. */
const FIT_CLASS = 'dsh-claude-process-summary-fit'
/** The tinted copy inside the band, carrying cloned parts rather than `data-text`. */
const GLYPHS_CLASS = 'dsh-claude-process-summary-glyphs'

/** One figure of the summary: the words around its count. */
interface SummaryPart {
  figure: ProcessFigure
  before: string
  count: number
  after: string
}

/** What one group says: the figures in both wordings, and the sentence for the name. */
interface SummaryReading {
  full: SummaryPart[]
  compact: SummaryPart[]
  name: string
}

/**
 * Count direct body rows only; calls nested inside a tool row are not separate
 * group items.
 *
 * @param content - the group's content box.
 * @returns one count per figure.
 */
function countProcessItems(content: Element): ProcessCounts {
  const counts: ProcessCounts = { thinking: 0, output: 0, tool: 0, record: 0 }
  for (const row of content.children) {
    const kind = row.getAttribute(FLOW_KIND_ATTRIBUTE)
    if (kind === null) continue
    if (kind === ASSISTANT_STEP_KIND) {
      if (row.getAttribute(CHAT_GROUP_PART_ATTRIBUTE) === CHAT_GROUP_PART_REASONING) counts.thinking += 1
      else counts.output += 1
    } else if (kind === TOOL_CALL_KIND) counts.tool += 1
    else counts.record += 1
  }
  return counts
}

/**
 * One figure's words in one form, the count standing where the braces are.
 *
 * @param figure - which figure.
 * @param form - which wording.
 * @param count - the figure's count.
 * @returns the words, with the count in them.
 */
/** One figure's words in one form, the count standing where the braces are. */
function figureWords(figure: ProcessFigure, form: SummaryForm, count: number) {
  const words = WORDS[figure]
  const template = form === 'compact' ? words.compact : count === 1 ? words.one : words.other
  const at = template.indexOf('{count}')
  return at < 0
    ? { before: template, after: '' }
    : { before: template.slice(0, at), after: template.slice(at + '{count}'.length) }
}

/**
 * The figures a group shows, the empty ones left out.
 *
 * @param counts - one count per figure.
 * @param form - which wording.
 * @returns the parts, in the order the summary reads them.
 */
function summaryParts(counts: ProcessCounts, form: SummaryForm): SummaryPart[] {
  const parts: SummaryPart[] = []
  for (const figure of FIGURES) {
    if (counts[figure] === 0) continue
    const { before, after } = figureWords(figure, form, counts[figure])
    parts.push({ figure, before, count: counts[figure], after })
  }
  return parts
}
/**
 * One form's line of text, for the header's name and the fit measurement.
 *
 * @param parts - the figures.
 * @param form - which wording.
 * @returns the sentence.
 */
function summaryText(parts: readonly SummaryPart[], form: SummaryForm) {
  const separator = form === 'full' ? FULL_SEPARATOR : COMPACT_SEPARATOR
  let text = ''
  parts.forEach((part, at) => {
    text += (at === 0 ? '' : separator) + part.before + part.count + part.after
  })
  return text
}

export function createProcessSummary() {
  const named = new Map<HTMLElement, { name: string, summary: HTMLElement }>()
  let watchedSummaries: HTMLElement[] = []
  let stopSummarySizes: (() => void) | null = null
  const leaving = new Map<HTMLElement, number>()
  const pending = new Set<Element>()
  let queued = false
  let stopped = false
  let cancelFrame: (() => void) | null = null
  /** Natural widths by sentence and font face, so a header that has not changed is never measured twice. */
  /** The sentence each summary's band was built for, so a band is rebuilt only when it changes. */
  const bandSentences = new WeakMap<HTMLElement, string>()
  const fitWidths = new Map<string, number>()
  const FIT_WIDTH_LIMIT = 512
  const fitEpoch = new WeakMap<HTMLElement, string>()
  /** Headers the page does not render; their size report measures them when they show. */
  const unseen = new Set<HTMLElement>()
  let watchedUnseen: HTMLElement[] = []
  let stopUnseenSizes: (() => void) | null = null

  /** One figure's count, rolled from the one it showed. */
  const setCount = (roll: HTMLElement, count: number) => {
    const text = String(count)
    const current = roll.querySelector(`[${ROLL_ATTR}]:not([${ROLL_ATTR}="exit"])`) as HTMLElement | null
    if (current !== null && current.textContent === text) return
    const sizer = roll.firstElementChild as HTMLElement
    sizer.textContent = text
    const animate = current !== null && !motionReduced()
    if (current !== null) {
      if (animate) {
        current.setAttribute(ROLL_ATTR, 'exit')
        leaving.set(current, window.setTimeout(() => {
          leaving.delete(current)
          current.remove()
        }, ROLL_MS))
      } else current.remove()
    }
    const digit = buildElement('span', 'dsh-claude-process-summary-digit', text)
    digit.setAttribute(ROLL_ATTR, animate ? 'enter' : 'settled')
    roll.appendChild(digit)
  }

  /** The summary span of one header, its hidden measurement standing inside it. */
  /**
   * Keep the running group's band in step with its summary.
   *
   * The band holds a copy of the parts, not the words: the digits are cloned at
   * their settled state, so the copy does not roll along with the count — a rolling
   * digit would put two different numbers inside the same band. A sentence that has
   * not changed keeps the band it has; the host rewrites the header often, and every
   * rewrite would otherwise rebuild the copy under the reader's eyes.
   *
   * @param summary - the header's summary element.
   * @param running - whether the group is still working; a finished one wears none.
   * @param sentence - the summary's own words this pass, for the comparison.
   */
  const syncBand = (summary: HTMLElement, running: boolean, sentence: string) => {
    const standing = summary.querySelector<HTMLElement>(`:scope > .${SWEEP_BAND_CLASS}`)
    if (!running) {
      standing?.remove()
      bandSentences.delete(summary)
      return
    }
    if (standing !== null && bandSentences.get(summary) === sentence) return
    const copies: Node[] = []
    for (const child of summary.children) {
      const part = child as HTMLElement
      if (part.dataset.figure === undefined) continue
      const copy = part.cloneNode(true) as HTMLElement
      for (const digit of copy.querySelectorAll(`[${ROLL_ATTR}]`)) {
        if (digit.getAttribute(ROLL_ATTR) === 'exit') digit.remove()
        else digit.setAttribute(ROLL_ATTR, 'settled')
      }
      copies.push(copy)
    }
    const existing = standing?.firstElementChild ?? null
    if (existing === null) {
      const built = buildSweepBand(null)
      built.glyphs.classList.add(GLYPHS_CLASS)
      built.glyphs.replaceChildren(...copies)
      summary.appendChild(built.band)
    } else {
      existing.replaceChildren(...copies)
    }
    bandSentences.set(summary, sentence)
  }

  const summaryOf = (header: HTMLElement) => {
    const existing = header.querySelector(`:scope > .${SUMMARY_CLASS}`) as HTMLElement | null
    if (existing !== null) return existing
    const summary = buildElement('span', SUMMARY_CLASS)
    summary.setAttribute(QUIET_ATTR, '')
    summary.setAttribute('aria-hidden', 'true')
    summary.appendChild(buildElement('span', FIT_CLASS))
    header.appendChild(summary)
    return summary
  }
  const fitOf = (summary: HTMLElement) => summary.firstElementChild as HTMLElement

  /** Measure against the containing block: the content-sized header would otherwise validate its current wording. */
  const availableWidth = (header: HTMLElement, summary: HTMLElement) => {
    const style = getComputedStyle(header)
    const parent = header.parentElement
    const parentStyle = parent === null ? null : getComputedStyle(parent)
    const limit = parent === null || parentStyle === null
      ? header.clientWidth
      : parent.clientWidth - (parseFloat(parentStyle.paddingLeft) || 0) - (parseFloat(parentStyle.paddingRight) || 0)
    const gap = parseFloat(style.columnGap) || 0
    let room = limit
      - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)
      - (parseFloat(style.borderLeftWidth) || 0) - (parseFloat(style.borderRightWidth) || 0)
    for (const child of header.children) {
      if (child === summary) continue
      const width = inPagePixels(child.getBoundingClientRect().width)
      if (width > 0) room -= width + gap
    }
    return Math.max(0, room)
  }

  const faceSignature = (fit: HTMLElement) => {
    const kept = fitEpoch.get(fit)
    if (kept !== undefined) return kept
    const style = getComputedStyle(fit)
    const signature = style.fontSize + '|' + style.fontFamily + '|' + style.fontWeight + '|' + style.letterSpacing
    fitEpoch.set(fit, signature)
    return signature
  }

  /** Reuse measurements for repeated sentences under the same font face. */
  const fitWidthOf = (fit: HTMLElement, sentence: string) => {
    const key = sentence + '|' + faceSignature(fit)
    const known = fitWidths.get(key)
    if (known !== undefined) return known
    if (fit.textContent !== sentence) fit.textContent = sentence
    const width = inPagePixels(fit.getBoundingClientRect().width)
    if (fitWidths.size >= FIT_WIDTH_LIMIT) fitWidths.clear()
    fitWidths.set(key, width)
    return width
  }

  /** The wording a rendered header has room for. */
  const formOf = (header: HTMLElement, summary: HTMLElement, sentence: string): SummaryForm =>
    fitWidthOf(fitOf(summary), sentence) <= availableWidth(header, summary) ? 'full' : 'compact'

  /** What the group holds, or null for a group with nothing counted. */
  const readingOf = (group: Element): SummaryReading | null => {
    const content = group.querySelector(PROCESS_CONTENT_SELECTOR)
    if (content === null) return null
    const counts = countProcessItems(content)
    const full = summaryParts(counts, 'full')
    if (full.length === 0) return null
    return { full, compact: summaryParts(counts, 'compact'), name: summaryText(full, 'full') }
  }

  /** Draw one header's summary part by part, so each count rolls in place. */
  const render = (summary: HTMLElement, parts: readonly SummaryPart[], form: SummaryForm, running: boolean) => {
    summary.setAttribute(FORM_ATTR, form)
    summary.toggleAttribute(RUNNING_ATTR, running)
    const separator = form === 'full' ? FULL_SEPARATOR : COMPACT_SEPARATOR
    const kept = new Set(parts.map(part => part.figure))
    for (const stale of [...summary.children]) {
      if (stale === fitOf(summary)) continue
      if (stale.classList.contains(SWEEP_BAND_CLASS)) continue
      if (!kept.has((stale as HTMLElement).dataset.figure as ProcessFigure)) stale.remove()
    }
    let previous: Element | null = null
    for (const part of parts) {
      let element = summary.querySelector(`:scope > [data-figure="${part.figure}"]`) as HTMLElement | null
      if (element === null) {
        element = buildElement('span', 'dsh-claude-process-summary-part')
        element.dataset.figure = part.figure
        element.append(buildElement('span', 'dsh-claude-process-summary-words'), buildElement('span', 'dsh-claude-process-summary-roll'), buildElement('span', 'dsh-claude-process-summary-words'))
        element.children[1].appendChild(buildElement('span', 'dsh-claude-process-summary-sizer'))
      }
      const place: Element | null = previous === null
        ? fitOf(summary).nextElementSibling
        : previous.nextElementSibling
      if (place !== element) summary.insertBefore(element, place)
      const [before, roll, after] = element.children as HTMLCollectionOf<HTMLElement>
      const lead = previous === null ? part.before : separator + part.before
      if (before.textContent !== lead) before.textContent = lead
      if (after.textContent !== part.after) after.textContent = part.after
      setCount(roll, part.count)
      previous = element
    }
    syncBand(summary, running, summaryText(parts, form))
  }

  /** Take one header's summary down and give the host's words back. */
  const release = (header: HTMLElement) => {
    const kept = named.get(header)
    header.querySelector(`:scope > .${SUMMARY_CLASS}`)?.remove()
    for (const label of header.querySelectorAll(`:scope > [${REPLACED_ATTR}]`)) label.removeAttribute(REPLACED_ATTR)
    if (kept !== undefined && header.getAttribute('aria-label') === kept.name) header.removeAttribute('aria-label')
    named.delete(header)
    unseen.delete(header)
    header.closest(PROCESS_GROUP_SELECTOR)?.removeAttribute(SUMMARY_ATTR)
  }

  /** Share one size subscription across summaries. */
  const watchSummaries = (summaries: HTMLElement[]) => {
    if (sameElements(summaries, watchedSummaries)) return
    if (stopSummarySizes !== null) stopSummarySizes()
    watchedSummaries = summaries
    stopSummarySizes = summaries.length === 0 ? null : observeSize(summaries, entries => {
      for (const entry of entries) {
        const group = entry.target.closest(PROCESS_GROUP_SELECTOR)
        if (group !== null) queue(group)
      }
    })
  }

  const sameElements = (next: readonly HTMLElement[], watched: readonly HTMLElement[]) => {
    if (next.length !== watched.length) return false
    for (let index = 0; index < next.length; index += 1) {
      if (next[index] !== watched[index]) return false
    }
    return true
  }

  /** Watch the unmeasured headers; the first report of a hidden one says nothing. */
  const watchUnseen = () => {
    for (const header of unseen) if (!header.isConnected) unseen.delete(header)
    const headers = [...unseen]
    if (sameElements(headers, watchedUnseen)) return
    if (stopUnseenSizes !== null) stopUnseenSizes()
    watchedUnseen = headers
    stopUnseenSizes = headers.length === 0 ? null : observeSize(headers, entries => {
      const shown: Element[] = []
      for (const entry of entries) {
        const header = entry.target as HTMLElement
        if (!unseen.has(header) || !rendered(header)) continue
        const group = header.closest(PROCESS_GROUP_SELECTOR)
        if (group !== null) shown.push(group)
      }
      if (shown.length === 0) return
      const pass = { forms: new Map<HTMLElement, SummaryForm>(), deferred: new Map<Element, string>() }
      readForms(shown, pass)
      for (const candidate of writeForms(shown, pass)) queue(candidate)
    })
  }

  /** Write each group's summary, keeping the host's accessible name as the full sentence. */
  const flush = (groups: readonly Element[], forms: Map<HTMLElement, SummaryForm>) => {
    for (const group of groups) {
      if (!group.isConnected) continue
      const header = group.querySelector<HTMLElement>(PROCESS_ACTIVITY_SELECTOR)
      if (header === null) continue
      const reading = readingOf(group)
      if (reading === null) {
        if (named.has(header)) release(header)
        continue
      }
      const form = forms.get(header)
      if (form === undefined) continue
      const summary = summaryOf(header)
      render(summary, form === 'full' ? reading.full : reading.compact, form, header.querySelector(SHIMMER_SELECTOR) !== null)
      if (header.getAttribute('aria-label') !== reading.name) header.setAttribute('aria-label', reading.name)
      const known = named.get(header)
      if (known === undefined) named.set(header, { name: reading.name, summary })
      else {
        known.name = reading.name
        known.summary = summary
      }
      if (!group.hasAttribute(SUMMARY_ATTR)) group.setAttribute(SUMMARY_ATTR, '')
      for (const label of header.querySelectorAll(PROCESS_HEADER_LABEL_SELECTOR)) {
        if (label.hasAttribute(FLOW_KIND_ATTRIBUTE) || label.hasAttribute('data-slot')) label.removeAttribute(REPLACED_ATTR)
        else label.setAttribute(REPLACED_ATTR, '')
      }
    }
    dropDetached()
    watchSummaries([...named.values()].map(entry => entry.summary))
  }

  type Pass = { forms: Map<HTMLElement, SummaryForm>, deferred: Map<Element, string> }

  /** The read half: the wording each group's header has room for. */
  const readForms = (candidates: Iterable<Element>, pass: Pass) => {
    for (const candidate of candidates) {
      if (!candidate.isConnected) continue
      const header = candidate.querySelector<HTMLElement>(PROCESS_ACTIVITY_SELECTOR)
      const reading = readingOf(candidate)
      if (header === null || reading === null) continue
      const sentence = summaryText(reading.full, 'full')
      const summary = header.querySelector(`:scope > .${SUMMARY_CLASS}`) as HTMLElement | null
      if (summary === null || fitOf(summary).textContent !== sentence) {
        pass.deferred.set(candidate, sentence)
        continue
      }
      if (!rendered(header)) {
        unseen.add(header)
        continue
      }
      unseen.delete(header)
      pass.forms.set(header, formOf(header, summary, sentence))
    }
  }

  /**
   * The write half.
   *
   * @returns the groups whose measuring text it wrote, for the next pass to measure.
   */
  const writeForms = (groups: readonly Element[], pass: Pass) => {
    const measureNext: Element[] = []
    for (const [candidate, sentence] of pass.deferred) {
      if (!candidate.isConnected) continue
      const header = candidate.querySelector<HTMLElement>(PROCESS_ACTIVITY_SELECTOR)
      if (header === null) continue
      const fit = fitOf(summaryOf(header))
      if (fit.textContent !== sentence) fit.textContent = sentence
      measureNext.push(candidate)
    }
    flush(groups, pass.forms)
    watchUnseen()
    return measureNext
  }

  /** A header the host replaced or unmounted takes nothing more from this module. */
  const dropDetached = () => {
    for (const header of [...named.keys()]) {
      if (!header.isConnected) release(header)
    }
  }

  /** Run one pass over these groups on the next frame, once per batch. */
  const queue = (group: Element) => {
    if (stopped) return
    pending.add(group)
    if (queued) return
    queued = true
    cancelFrame = requestFrame({
      write() {
        const pass: Pass = { forms: new Map<HTMLElement, SummaryForm>(), deferred: new Map<Element, string>() }
        readForms([...pending], pass)
        const measureNext = writeForms([...pending], pass)
        pending.clear()
        queued = false
        for (const candidate of measureNext) queue(candidate)
      },
    })
  }

  /** Every group on the page, for a batch that changed something inside one of them. */
  const groups = observeMatches<HTMLElement>(PROCESS_GROUP_SELECTOR)
  const stopBus = subscribeMutations(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [FLOW_KIND_ATTRIBUTE, CHAT_GROUP_PART_ATTRIBUTE] }, () => {
    dropDetached()
    for (const group of groups.all()) queue(group)
  })
  for (const group of groups.all()) queue(group)

  return {
    /** Re-read every group now, for a batch that changed nothing structural. */
    sync() {
      for (const group of groups.all()) queue(group)
    },
    stop() {
      stopped = true
      cancelFrame?.()
      stopBus()
      groups.release()
      stopSummarySizes?.()
      stopUnseenSizes?.()
      for (const timer of leaving.values()) window.clearTimeout(timer)
      leaving.clear()
      for (const header of [...named.keys()]) release(header)
      pending.clear()
    },
  }
}

/**
 * A profiling panel the page shows while its URL carries `#smooth-chat-profile`:
 * per-batch mutation callbacks by subscription shape, the reveal's paint frames,
 * frame gaps and long tasks, all over the last 10 s. Off the hot path unless
 * the hash is present: the install reads the flag once and mounts nothing else.
 */
import type { HostContext } from './host'

interface Bucket { calls: number, total: number, max: number }

export interface ProfileSink {
  /** One mutation callback, by the subscription's shape. */
  callback(shape: string, ms: number): void
  /** One reveal paint frame. */
  paint(ms: number): void
}

const PANES: ProfileSink[] = []
export const profiling = () => PANES.length > 0
/** The hooks the bus and the painter call; a no-op when no pane is mounted. */
export const profileSink: ProfileSink = {
  callback: (shape, ms) => { for (const pane of PANES) pane.callback(shape, ms) },
  paint: (ms) => { for (const pane of PANES) pane.paint(ms) },
}

/** The subscription shapes a page may see, for the bus to name its callbacks. */
export function subscriptionShape(options: { childList?: boolean, characterData?: boolean, attributes?: boolean, attributeFilter?: string[] }): string {
  return [options.childList ? 'c' : '', options.characterData ? 'd' : '', options.attributes ? 'a' : '', ...(options.attributeFilter ?? [])].join(' ').trim() || '(none)'
}

const WINDOW_MS = 10000

/** Mount the panel; @returns its teardown. */
export function installProfiler(_ctx: HostContext): () => void {
  const callbacks = new Map<string, Bucket>()
  let paintCalls = 0, paintTotal = 0, paintMax = 0
  const gaps: { at: number, ms: number }[] = []
  const longTasks: { at: number, ms: number }[] = []
  const pane: ProfileSink = {
    callback(shape, ms) {
      const b = callbacks.get(shape) ?? { calls: 0, total: 0, max: 0 }
      b.calls += 1; b.total += ms; b.max = Math.max(b.max, ms)
      callbacks.set(shape, b)
    },
    paint(ms) { paintCalls += 1; paintTotal += ms; paintMax = Math.max(paintMax, ms) },
  }
  PANES.push(pane)

  const el = document.createElement('pre')
  el.id = 'dsh-smooth-chat-profile'
  el.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:99999;max-width:520px;max-height:60vh;overflow:auto;margin:0;padding:8px 10px;background:rgba(20,22,26,.92);color:#e8eaed;font:11px/1.45 ui-monospace,Consolas,monospace;border-radius:8px;white-space:pre;pointer-events:none'
  document.body.appendChild(el)

  let last = 0
  let raf = 0
  const loop = (now: number) => {
    if (last > 0) gaps.push({ at: now, ms: now - last })
    last = now
    raf = requestAnimationFrame(loop)
  }
  raf = requestAnimationFrame(loop)
  let observer: PerformanceObserver | null = null
  try {
    observer = new PerformanceObserver((list) => { for (const e of list.getEntries()) longTasks.push({ at: e.startTime, ms: e.duration }) })
    observer.observe({ type: 'longtask', buffered: false })
  } catch { /* a browser without longtask entries reports none */ }

  const timer = window.setInterval(() => {
    const now = performance.now()
    while (gaps.length > 0 && now - gaps[0].at > WINDOW_MS) gaps.shift()
    while (longTasks.length > 0 && now - longTasks[0].at > WINDOW_MS) longTasks.shift()
    const sorted = gaps.map((g) => g.ms).sort((a, b) => a - b)
    const q = (p: number) => sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]
    const lines: string[] = []
    lines.push('dsh-smooth-chat · last 10 s')
    lines.push('features ' + (document.body.getAttribute('data-dsh-smooth-chat-features') ?? 'none') + (window.location.hash.includes('smooth-chat-off') ? '  (off: ' + (window.location.hash.match(/smooth-chat-off=([\w,-]+)/)?.[1] ?? '') + ')' : ''))
    lines.push('frames ' + sorted.length + '  gap p50 ' + q(0.5).toFixed(1) + '  p95 ' + q(0.95).toFixed(1) + '  p99 ' + q(0.99).toFixed(1) + '  max ' + (sorted[sorted.length - 1] ?? 0).toFixed(1) + ' ms')
    lines.push('frames >50ms ' + gaps.filter((g) => g.ms > 50).length + '  >100ms ' + gaps.filter((g) => g.ms > 100).length + '   longtasks ' + longTasks.length + ' (' + longTasks.reduce((a, g) => a + g.ms, 0).toFixed(0) + ' ms, max ' + (longTasks.reduce((a, g) => Math.max(a, g.ms), 0)).toFixed(0) + ')')
    lines.push('reveal paint ' + paintCalls + ' calls  ' + paintTotal.toFixed(0) + ' ms  max ' + paintMax.toFixed(1))
    // The engine's own tallies. A paint of a millisecond and a scan of ten is a
    // different fault from the other way round, and neither shows in the frame
    // numbers: a page can keep 60 Hz and still feel like it stutters if the work
    // lands in one task per batch.
    const reveal = (globalThis as { __dshSmoothChatReveal?: { batches: number, skips: Record<string, number>, stats?: { scanMs: number, maxScanMs: number, chars: number, maxBatch: number, maxGapMs: number, gapsOver50: number } } }).__dshSmoothChatReveal
    if (reveal !== undefined) {
      const stats = reveal.stats
      lines.push('reveal batches ' + reveal.batches
        + (stats === undefined ? '' : '  scan ' + stats.scanMs.toFixed(0) + ' ms  max ' + stats.maxScanMs.toFixed(1) + '  chars ' + stats.chars + '  max batch ' + stats.maxBatch
          + '  gap max ' + stats.maxGapMs.toFixed(0) + ' ms (' + stats.gapsOver50 + ' over 50)'))
      const skips = Object.entries(reveal.skips).filter(([, count]) => count > 0)
      if (skips.length > 0) lines.push('reveal skips ' + skips.map(([why, count]) => why + ' ' + count).join('  '))
    }
    const follow = (globalThis as { __dshSmoothChatFollow?: { reports: number, movedMax: number, movedSum: number, slides: number, refused: Record<string, number> } }).__dshSmoothChatFollow
    if (follow !== undefined) {
      lines.push('follow reports ' + follow.reports + '  slides ' + follow.slides + '  moved max ' + follow.movedMax.toFixed(0) + '  sum ' + follow.movedSum.toFixed(0))
      const refused = Object.entries(follow.refused).filter(([, count]) => count > 0)
      if (refused.length > 0) lines.push('follow refused ' + refused.map(([why, count]) => why + ' ' + count).join('  '))
    }
    const rise = (globalThis as { __dshSmoothChatRise?: { arrived: number, subArrived: number, departed: number, faded: number, exited: number, skipped: Record<string, number> } }).__dshSmoothChatRise
    if (rise !== undefined) {
      lines.push('rise arrived ' + rise.arrived + '  sub ' + rise.subArrived + '  departed ' + rise.departed + '  faded ' + rise.faded + '  exited ' + rise.exited)
      const skipped = Object.entries(rise.skipped).filter(([, count]) => count > 0)
      if (skipped.length > 0) lines.push('rise skipped ' + skipped.map(([why, count]) => why + ' ' + count).join('  '))
    }
    lines.push('callbacks (shape: calls / total / max):')
    for (const [shape, b] of [...callbacks.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 12)) lines.push('  ' + shape + ': ' + b.calls + ' / ' + b.total.toFixed(0) + ' / ' + b.max.toFixed(1))
    el.textContent = lines.join('\n')
  }, 1000)

  return () => {
    window.clearInterval(timer)
    cancelAnimationFrame(raf)
    observer?.disconnect()
    el.remove()
    const at = PANES.indexOf(pane)
    if (at !== -1) PANES.splice(at, 1)
  }
}

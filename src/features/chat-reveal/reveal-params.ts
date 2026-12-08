import { motionMs } from '../../shared/motion'

// The build reads these constants to write the step rules.
export { CHAT_REVEAL_COLOR_VAR, CHAT_REVEAL_HIGHLIGHT_PREFIX, CHAT_REVEAL_MIN_OPACITY, CHAT_REVEAL_STEPS } from '../../constants'
/** The fade runs on the streaming answer's own token: characters arrive many per second, and a fade as short as an entrance's ends before the next arrival, which reads as a swap. Changing this duration requires reviewing CHAT_REVEAL_STEPS (D9). */
export const CHAT_REVEAL_MS = motionMs('--dsh-claude-duration-stream-fade')
/** Folding rewrites a still-streaming container; skip it until React's mutations settle. */
export const CHAT_REVEAL_FOLD_QUIET_MS = 400
/** Oversized batches are shown without reveal. */
export const CHAT_REVEAL_BURST_LIMIT = 10000
/** Bound all overlapping batches together, before allocating character segments. */
export const CHAT_REVEAL_ACTIVE_LIMIT = 2048
/** How many characters a container that just appeared may hold and still count as "the start of an answer". */
export const CHAT_REVEAL_FIRST_SIGHT_LIMIT = 200
/**
 * How long a streaming container keeps its snapshot after its mark goes.
 *
 * The host drops `data-streaming` between chunks, on a re-render, or while it
 * swaps the box the answer is drawn in. Treating that as the end of the stream
 * threw the snapshot away, and the batch after the mark came back found no
 * snapshot — past CHAT_REVEAL_FIRST_SIGHT_LIMIT characters it is then read as
 * history and never fades again, so the rest of a long answer arrived solid.
 * A blip is not an ending; a second is far longer than any re-render and far
 * shorter than a reader would wait for the next answer.
 */
export const CHAT_REVEAL_SNAPSHOT_GRACE_MS = 1000
/**
 * A gap between frames longer than this means no frame was drawn in between (a
 * held-up main thread). It is a stall, not a slow page: a host that renders a
 * markdown batch in 50 ms is working, and the fade has to keep its own clock
 * there. Compensating a merely slow frame would advance every segment by one
 * nominal frame per drawn frame, so a 240 ms fade would take 720 ms at 50 ms a
 * frame and 1.4 s at 100 ms — text sitting faint long after it arrived, which
 * reads as the stream stalling.
 */

/** A normal frame at 60 Hz; the compensation subtracts it from the blank so segments continue where they were. */
export const CHAT_REVEAL_NOMINAL_FRAME_MS = 16.7
/** A frame gap longer than this counts as slow: under 20 fps the fade's steps sit for tens of milliseconds each. */
export const CHAT_REVEAL_SLOW_FRAME_MS = 50
/** This many slow frames in a row before the engine gives way; one long task must not switch the fade off. */
export const CHAT_REVEAL_SLOW_FRAME_RUN = 4
/** A gap this long is a hidden page (rAF stopped), not a busy main thread. */
export const CHAT_REVEAL_HIDDEN_GAP_MS = 1000
/** How long after giving way new characters are let through at full strength. */
export const CHAT_REVEAL_YIELD_MS = 3000
/** The most characters the rewritten middle may hold and still be diffed; beyond it the whole block was rewritten. */
export const CHAT_REVEAL_REWRITE_DIFF_BUDGET = 4096
/**
 * A batch big enough to be the host's own work, not a stream of characters:
 * closing a code fence, laying out a table, replacing a block. The count is
 * mutation records, and a streaming append is one or two.
 */
export const CHAT_REVEAL_OVERLOAD_RECORDS = 120
/**
 * A batch this long after the last one means the main thread was already full.
 * The host's commit ran for most of that gap, and the fade's own work would be
 * stacked on top of a task that has already missed its frame: it pays nothing
 * and costs the next frame.
 */
// The gap clause that stood here is gone: a gap says nothing about the batch in
// hand, and on a host that shows one tool call at a time it silenced the fade
// for every batch that followed a tool call. See reveal-engine.ts.
/**
 * Where the fade must not reach.
 *
 * A character that arrives faint inside a code fence, a link or a formula reads
 * as a rendering fault rather than as arrival: the fence has its own syntax
 * colours, a link's text is one run that a fade splits into two brightnesses, and
 * KaTeX positions its own spans so a range across them paints at the wrong
 * place. Ported from dsh-stream-focus's `highlight-fade` SKIP list.
 */
export const CHAT_REVEAL_SKIP_SELECTOR = 'code,pre,a,.katex,script,style'

/** The most characters a diffed rewrite may add and still animate. */
export const CHAT_REVEAL_LOCAL_REWRITE_LIMIT = 64

/** One fading stretch of characters. */
export interface RevealRun {
  /** The streaming container the characters arrived in. */
  container: Element
  /** Offset into the container's joined text, and how many UTF-16 units. */
  start: number
  length: number
  /** When this segment starts to fade, on the page's arrival clock (the state's cursor); it may lie ahead of now while a batch is queued behind an earlier one. */
  bornAt: number
  /** The element whose colour was last published for this segment. */
  colorElement: HTMLElement | null
}

/** One text node's offset in the container's text, with the text it held when the scan read it. */
export interface RevealTextEntry {
  node: Text
  start: number
  data: string
}

/** A streaming container's text length and the nodes it is made of. */
export interface RevealSnapshot {
  length: number
  entries: RevealTextEntry[]
}

/** Per-session state: the engine replaces it on the session broadcast and on teardown (D91). */
export function createRevealState(): RevealState {
  return {
    liveRuns: [],
    historyContainers: new WeakSet<Element>(),
    textSnapshots: new WeakMap<Element, RevealSnapshot>(),
    foldQuietUntil: new WeakMap<Element, number>(),
    liveContainers: [],
    blips: new Map<Element, number>(),
    cursor: 0,
    lastFrameAt: 0,
    slowFrames: 0,
    yieldUntil: 0,
    cancelPaintFrame: null,
    skips: { yielded: 0, firstSight: 0, burst: 0, rewrite: 0, noRanges: 0, noAlign: 0, tooMany: 0 },
    stats: { chars: 0, maxBatch: 0, maxBornAheadMs: 0, scanMs: 0, maxScanMs: 0, over4ms: 0, maxGapMs: 0, gapsOver50: 0 },
    baselinePending: false,
  }
}

/** Scan and paint modules share this object so scalar state writes remain visible to both. */
export interface RevealState {
  /** A session switch baselines already mounted streams before new appends fade (D91). */
  baselinePending: boolean
  /** The segments still fading. */
  liveRuns: RevealRun[]
  /** Streaming containers already on the page when the engine installed: they are history and do not replay. */
  historyContainers: WeakSet<Element>
  /** Each streaming container's text snapshot, written by the scan and reused by the paint. */
  textSnapshots: WeakMap<Element, RevealSnapshot>
  /** Containers the reader just folded, quiet until this moment. */
  foldQuietUntil: WeakMap<Element, number>
  /** The streaming containers on the page at the last full scan; segments and snapshots of the ones gone are dropped. */
  liveContainers: Element[]
  /**
   * Containers that lost their mark and when: kept until
   * CHAT_REVEAL_SNAPSHOT_GRACE_MS passes, because a blip must not cost the
   * rest of the answer its fade. Only this map is pruned, so it is a strong
   * reference and is emptied on every path that drops a container.
   */
  blips: Map<Element, number>
  /** The moment the next character may start fading: every batch is scheduled on this one clock, across containers too, so a character is never brighter than one that arrived before it. */
  cursor: number
  /** The last paint frame's timestamp; 0 before the first. */
  lastFrameAt: number
  /** Slow frames in a row; at CHAT_REVEAL_SLOW_FRAME_RUN the engine gives way. */
  slowFrames: number
  /** New characters are not queued before this moment: the main thread is busy (see the painter's yield). */
  yieldUntil: number
  /** Cancels the queued paint frame; null when none. */
  cancelPaintFrame: (() => void) | null
  /**
   * What a batch cost, counted where the scan runs. A reader reporting that the
   * output 'pauses' is describing a task that held the main thread; without
   * these numbers the only way to find it is to guess, and a guess here costs
   * a release.
   */
  stats: {
    /** Characters queued for a fade, over the whole stream. */
    chars: number
    /** The most characters one batch queued: a batch that rewrote a paragraph at once. */
    maxBatch: number
    /**
     * The longest a character was queued before it could be seen, in ms.
     *
     * A segment born in the future is in the DOM and drawn at nought opacity, so
     * this is dead time the reader sees as a pause. Kept at one frame
     * (reveal-diff.ts): past that the text waits where nobody can read it and
     * then lands in a block.
     */
    maxBornAheadMs: number
    /** Total time inside the scan, in ms. */
    scanMs: number
    /** The longest single scan, in ms: past a frame's budget it is a visible pause. */
    maxScanMs: number
    /** Scans that took longer than 4ms, which is a quarter of a 60Hz frame. */
    over4ms: number
    /**
     * The longest wait between two batches, in ms. Recorded, never acted on: a
     * gap measures the task before this batch, so it is not an overload signal.
     * It is the one number that separates a pause the host's delivery made from
     * one this plugin's work made — the two need opposite fixes.
     */
    maxGapMs: number
    /** Batches that arrived more than 50ms after the one before: what a reader sees as a pause. */
    gapsOver50: number
  }
  /**
   * Why a batch drew nothing, counted where the scan decides it. Two reasons
   * cover every case a reader would call 'the text just appeared': the engine
   * gave way to a busy main thread, and a container it had no snapshot for
   * (a row the host remounted, or history). A report of 'no fade' without
   * these numbers is a guess.
   */
  skips: {
    /** The main thread was busy: the batch's characters arrived solid. */
    yielded: number
    /** The container had no snapshot: history, or one the host remounted. */
    firstSight: number
    /** More characters arrived at once than a fade can stagger. */
    burst: number
    /** The batch rewrote a stretch too large to align. */
    rewrite: number
    /** Nothing in the new text was new. */
    noRanges: number
    /** The alignment gave up. */
    noAlign: number
    /** A burst past the limit of one fade. */
    tooMany: number
  }
}

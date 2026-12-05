/**
 * This plugin's own switches: the gates its features stand under, and the page
 * storage that keeps them.
 *
 * The host's settings service is namespaced and asynchronous, and what it stores
 * rides the session's own revision; these switches are a property of the plugin
 * on this machine, not of a conversation, so they are kept beside the page like a
 * reader's own preference. The key is the package's, so no other package's table
 * collides with it.
 *
 * They live in `core/` rather than beside a panel: `install.ts` reads them to
 * decide which features run, and a feature's gate is not a panel's property.
 *
 * Nothing in the plugin writes them any more — the settings page that did was
 * removed with the model seat. The subscription below stays because two features
 * stand down and back up on it, and it is the seam a page would write through if
 * one comes back; until then the switches are read from storage once per install.
 */
import { PACKAGE_NAME } from '@dsh-smooth-chat/contracts/package'

/** The switches the plugin's features are gated on. Durations are the tokens'; these are the gates. */
export interface MotionSettings {
  /** New characters fade in as they stream. */
  reveal: boolean
  /** A message the reader sends flies from the composer to its row. */
  sendFlight: boolean
  /** Doors roll, and their bodies fade with the roll. */
  fold: boolean
  /** The stream slides the column instead of the host's own jump. */
  follow: boolean
  /** The answer's first line takes the reading position, and the follow is handed over there. */
  answerAnchor: boolean
  /** The composer's caret is drawn and glides. */
  caret: boolean
  /** Off-screen rows skip layout. */
  rowSkip: boolean
  /** A thinking row opens by itself while the model works. */
  reasoningAutoOpen: boolean
}

export const DEFAULT_MOTION: MotionSettings = {
  reveal: true,
  sendFlight: true,
  fold: true,
  follow: true,
  // Off, as the early project ships it (prefs.ts: answerAnchor default false).
  // On, it jumps the reading position to the answer's first line at every
  // growth, which is the opposite of a smooth scroll — a reader who wants it
  // asks for it.
  answerAnchor: false,
  caret: true,
  rowSkip: true,
  reasoningAutoOpen: false,
}

const STORAGE_KEY = PACKAGE_NAME + ':motion'

/** The listeners told when a switch moves; a feature installs or stands down on it. */
const listeners = new Set<(next: MotionSettings) => void>()

function isSwitch(value: unknown): value is boolean {
  return typeof value === 'boolean'
}

/** Read the switches, with anything unreadable answered by its default. */
export function readMotion(): MotionSettings {
  let stored: unknown = null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw !== null) stored = JSON.parse(raw)
  } catch {
    // Storage refused (a page in a sandbox, a reader who cleared it): the
    // defaults are a working page, never a broken one.
    stored = null
  }
  const record = stored !== null && typeof stored === 'object' ? stored as Record<string, unknown> : {}
  const next = { ...DEFAULT_MOTION }
  for (const key of Object.keys(DEFAULT_MOTION) as (keyof MotionSettings)[]) {
    const value = record[key]
    if (isSwitch(value)) next[key] = value
  }
  return next
}

/** Hear every switch that moves; @returns unsubscribe. */
export function subscribeMotion(listener: (next: MotionSettings) => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

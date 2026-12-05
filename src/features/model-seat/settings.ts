/**
 * This plugin's own switches, kept in the page's storage.
 *
 * The host's settings service is namespaced and asynchronous, and what it
 * stores rides the session's own revision; these switches are a property of the
 * plugin on this machine, not of a conversation, so they are kept beside the
 * page like a reader's own preference. The key is the package's, so no other
 * package's table collides with it.
 */
import { PACKAGE_NAME } from '@dsh-smooth-chat/contracts/package'
import { DEFAULT_MOTION } from './seat'
import type { MotionSettings } from './seat'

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

/** Write a patch, tell every listener, and answer the switches as they stand. */
export function writeMotion(patch: Partial<MotionSettings>) {
  const next = { ...readMotion(), ...patch }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // A write that cannot be kept still applies for this page: the listeners
    // below are what makes the switch act now.
  }
  for (const listener of listeners) listener(next)
  return next
}

/** Hear every switch that moves; @returns unsubscribe. */
export function subscribeMotion(listener: (next: MotionSettings) => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** The kit the seat component reads: the same module, shaped for the props. */
export const motionSettingsKit = {
  read: readMotion,
  write: writeMotion,
  subscribe: subscribeMotion,
}

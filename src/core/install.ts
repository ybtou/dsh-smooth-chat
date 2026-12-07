/**
 * The install: the page stamp, the token and feature sheets, then every feature
 * whose behaviour no peer plugin owns, in manifest order. The teardown takes the
 * whole generation down in reverse.
 *
 * Which features run is read from the reader's switches (the panel behind the
 * composer's model seat) and re-read whenever one of them moves: a switch that
 * went off is uninstalled then, one that came on is installed then, so the
 * panel acts on the page instead of only recording a wish.
 */

import { bindHostServices } from '../engine/host-services'
import { closeHostSeats } from '@dsh-smooth-chat/engine/host'
import { installProfiler } from '@dsh-smooth-chat/engine/profiler'
import type { HostContext } from '@dsh-smooth-chat/engine/host'
import { PACKAGE_NAME, STYLE_STAMP_ATTR, VERSION_ATTR } from '../constants'
import { FEATURES } from '../features'
import { MAIN_SHEETS } from '../features/sheets'
import { readMotion, subscribeMotion } from './switches'
import type { MotionSettings } from './switches'
import { peerPresent } from './peer-plugin'
import type { Feature } from './feature'
import type { Ui } from './feature'
import { mountMainStylesheet, parkForeignSheets } from './stylesheet'

/**
 * Which switch a feature stands under. A feature the table does not name is not
 * the reader's to turn off: the seat that carries the panel is one, and so is
 * anything that only records what another feature reads.
 */
const GATE: Readonly<Record<string, keyof MotionSettings>> = {
  chatReveal: 'reveal',
  chatRise: 'reveal',
  chatSend: 'sendFlight',
  chatFold: 'fold',
  chatFollow: 'follow',
  // Its own switch, off by default: it moves the reading position at every
  // growth, which is not what a reader asking for a smooth scroll wants.
  chatAnchor: 'answerAnchor',
  caret: 'caret',
  rowSkip: 'rowSkip',
}

/**
 * Which features a peer plugin owns the behaviour of. The theme package carries
 * the same chat motion and the same marks, so while it is stamped on the page
 * this plugin keeps only the long-conversation layout; dsh-chat-ux, the package
 * the upstream motion was ported from, owns every behaviour here and is yielded
 * to whole.
 */
function ownedByPeer(feature: Feature) {
  if (peerPresent('dsh-chat-ux')) return true
  if (peerPresent('dsh-claude-style')) return feature.id !== 'rowSkip'
  return false
}

/**
 * Install this plugin's page side.
 *
 * @returns the teardown: every feature stopped in reverse install order, the
 *     body attributes and the sheets.
 */
export function installChatMotion(ctx: HostContext) {
  // The host services answer from here on; every accessor falls back to the
  // DOM when the host does not provide one (engine/host-services.ts).
  bindHostServices(ctx)
  parkForeignSheets()
  document.body.setAttribute(STYLE_STAMP_ATTR, PACKAGE_NAME)
  const version = (globalThis as { __dshSmoothChatVersion?: string }).__dshSmoothChatVersion
  if (version !== undefined) document.body.setAttribute(VERSION_ATTR, version)
  const stopSheet = mountMainStylesheet(MAIN_SHEETS)
  // A page opened with #smooth-chat-profile shows the panel; nothing else changes.
  const stopProfiler = window.location.hash.includes('smooth-chat-profile') ? installProfiler(ctx) : null

  const order = [...FEATURES].sort((left, right) => left.order - right.order)
  // #smooth-chat-off=chatFollow,chatReveal leaves those features out, so a stall
  // can be bisected on the machine it happens on without rebuilding anything.
  const switchedOff = new Set((window.location.hash.match(/smooth-chat-off=([\w,-]+)/)?.[1] ?? '').split(',').filter(Boolean))
  const ui: Ui = {}
  /** The features standing right now, by id, with what takes each one down. */
  const running = new Map<string, () => void>()

  const start = (feature: Feature) => {
    try {
      const own = feature.install(ctx, ui) ?? (() => {})
      running.set(feature.id, () => {
        try {
          own()
        } catch (error) {
          console.error(`[${PACKAGE_NAME}] "${feature.id}" failed on teardown:`, error)
        }
      })
    } catch (error) {
      console.error(`[${PACKAGE_NAME}] "${feature.id}" failed to install and was skipped:`, error)
    }
  }

  const stopFeature = (id: string) => {
    const stop = running.get(id)
    if (stop === undefined) return
    running.delete(id)
    stop()
  }

  /** Bring the page in line with the switches as they stand now. */
  const reconcile = () => {
    const motion = readMotion()
    // Downwards first, and in reverse install order: a feature that only reads
    // another's handle must go before the handle it was reading.
    for (const feature of [...order].reverse()) {
      if (!running.has(feature.id)) continue
      const gate = GATE[feature.id]
      if (gate === undefined || motion[gate]) continue
      stopFeature(feature.id)
    }
    for (const feature of order) {
      if (running.has(feature.id)) continue
      if (ownedByPeer(feature)) continue
      if (switchedOff.has(feature.id)) continue
      const gate = GATE[feature.id]
      if (gate !== undefined && !motion[gate]) continue
      start(feature)
    }
    // The panel names what is in force, so a bisect is readable from the picture alone.
    document.body.setAttribute('data-dsh-smooth-chat-features', [...running.keys()].join(','))
  }

  reconcile()
  const stopMotion = subscribeMotion(reconcile)

  return function teardown() {
    stopMotion()
    for (const feature of [...order].reverse()) stopFeature(feature.id)
    stopProfiler?.()
    document.body.removeAttribute('data-dsh-smooth-chat-features')
    document.body.removeAttribute(STYLE_STAMP_ATTR)
    document.body.removeAttribute(VERSION_ATTR)
    stopSheet()
    closeHostSeats()
  }
}

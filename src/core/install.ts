/**
 * The install: the page stamp, the token and feature sheets, then every feature
 * whose behaviour no peer plugin owns, in manifest order. The teardown takes the
 * whole generation down in reverse.
 */

import { closeHostSeats } from '@dsh-smooth-chat/engine/host'
import { installProfiler } from '@dsh-smooth-chat/engine/profiler'
import type { HostContext } from '@dsh-smooth-chat/engine/host'
import { PACKAGE_NAME, STYLE_STAMP_ATTR, VERSION_ATTR } from '../constants'
import { FEATURES } from '../features'
import { MAIN_SHEETS } from '../features/sheets'
import { peerPresent } from './peer-plugin'
import type { Feature } from './feature'
import type { Ui } from './feature'
import { mountMainStylesheet, parkForeignSheets } from './stylesheet'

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
  parkForeignSheets()
  document.body.setAttribute(STYLE_STAMP_ATTR, PACKAGE_NAME)
  const version = (globalThis as { __dshSmoothChatVersion?: string }).__dshSmoothChatVersion
  if (version !== undefined) document.body.setAttribute(VERSION_ATTR, version)
  const stopSheet = mountMainStylesheet(MAIN_SHEETS)
  // A page opened with #smooth-chat-profile shows the panel; nothing else changes.
  const stopProfiler = window.location.hash.includes('smooth-chat-profile') ? installProfiler(ctx) : null

  const order = [...FEATURES].sort((left, right) => left.order - right.order)
  const stops: (() => void)[] = []
  const ui: Ui = {}

  for (const feature of order) {
    if (ownedByPeer(feature)) continue
    try {
      const own = feature.install(ctx, ui) ?? (() => {})
      stops.push(() => {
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

  return function teardown() {
    for (const stop of stops.reverse()) stop()
    stopProfiler?.()
    document.body.removeAttribute(STYLE_STAMP_ATTR)
    document.body.removeAttribute(VERSION_ATTR)
    stopSheet()
    closeHostSeats()
  }
}

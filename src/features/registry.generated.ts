/**
 * Written by scripts/generate.mjs — do not edit.
 *
 * Every feature is a directory holding its manifest, its installer and the
 * sheets those name. This module is the only list of them: the feature array
 * and the sheet text are read from here, so adding a feature adds a directory.
 */

import type { Feature, FeatureManifest } from '../core/feature'

import caretManifest from './caret/caret.manifest'
import { install as installCaret } from './caret/caret'
import caretSheet0 from './caret/caret.css'
import chatAnchorManifest from './chat-anchor/chat-anchor.manifest'
import { install as installChatAnchor } from './chat-anchor/chat-anchor'
import chatFoldManifest from './chat-fold/chat-fold.manifest'
import { install as installChatFold } from './chat-fold/chat-fold'
import chatFoldSheet0 from './chat-fold/fold-motion.css'
import chatFollowManifest from './chat-follow/chat-follow.manifest'
import { install as installChatFollow } from './chat-follow/chat-follow'
import chatFollowSheet0 from './chat-follow/chat-follow.css'
import chatRevealManifest from './chat-reveal/chat-reveal.manifest'
import { install as installChatReveal } from './chat-reveal/chat-reveal'
import chatRiseManifest from './chat-rise/chat-rise.manifest'
import { install as installChatRise } from './chat-rise/chat-rise'
import chatSendManifest from './chat-send/chat-send.manifest'
import { install as installChatSend } from './chat-send/chat-send'
import chatSendSheet0 from './chat-send/send-flight.css'
import modelSeatManifest from './model-seat/model-seat.manifest'
import { install as installModelSeat } from './model-seat/model-seat'
import modelSeatSheet0 from './model-seat/effort-slider.css'
import modelSeatSheet1 from './model-seat/model-rows.css'
import modelSeatSheet2 from './model-seat/model-seat.css'
import modelSeatSheet3 from './model-seat/swapping-text.css'
import modelSeatSheet4 from './model-seat/sweep-band.css'
import rowSkipManifest from './row-skip/row-skip.manifest'
import { install as installRowSkip } from './row-skip/row-skip'
import rowSkipSheet0 from './row-skip/row-skip.css'

/** Every feature this plugin ships, in directory order; `order` decides the rest. */
export const FEATURES: readonly Feature[] = [
  { ...caretManifest, install: installCaret },
  { ...chatAnchorManifest, install: installChatAnchor },
  { ...chatFoldManifest, install: installChatFold },
  { ...chatFollowManifest, install: installChatFollow },
  { ...chatRevealManifest, install: installChatReveal },
  { ...chatRiseManifest, install: installChatRise },
  { ...chatSendManifest, install: installChatSend },
  { ...modelSeatManifest, install: installModelSeat },
  { ...rowSkipManifest, install: installRowSkip },
]

/** A manifest beside the text of each sheet file it may name. */
export interface FeatureSource {
  manifest: FeatureManifest
  sheets: Readonly<Record<string, string>>
}

/** The same features, paired with the sheet text their manifests point at. */
export const FEATURE_SOURCES: readonly FeatureSource[] = [
  { manifest: caretManifest, sheets: { 'caret.css': caretSheet0 } },
  { manifest: chatAnchorManifest, sheets: {} },
  { manifest: chatFoldManifest, sheets: { 'fold-motion.css': chatFoldSheet0 } },
  { manifest: chatFollowManifest, sheets: { 'chat-follow.css': chatFollowSheet0 } },
  { manifest: chatRevealManifest, sheets: {} },
  { manifest: chatRiseManifest, sheets: {} },
  { manifest: chatSendManifest, sheets: { 'send-flight.css': chatSendSheet0 } },
  { manifest: modelSeatManifest, sheets: { 'effort-slider.css': modelSeatSheet0, 'model-rows.css': modelSeatSheet1, 'model-seat.css': modelSeatSheet2, 'swapping-text.css': modelSeatSheet3, 'sweep-band.css': modelSeatSheet4 } },
  { manifest: rowSkipManifest, sheets: { 'row-skip.css': rowSkipSheet0 } },
]

import type { HostContext } from '@dsh-smooth-chat/engine/host'

/**
 * A feature's manifest: the data-only half the generated registry reads. This
 * plugin has no preferences, so a manifest names only what the feature reads
 * off the host, where its sheets rank, and how it installs.
 */
export interface FeatureManifest {
  id: string
  /** Install order: features listed later see a settled page. */
  order: number
  /** The host contract entries this feature reads (D3): documentation for readers, not a build input. */
  contracts: string[]
  /** The sheets beside the manifest, lowest rank first in the main style element. */
  stylesheets: { file: string, rank: number }[]
}

/** What the fold and the follow negotiate through, so the follow can stand down while a door rolls. */
export interface ChatFoldHandle {
  /**
   * Whether the door is opening a body right now.
   *
   * The follow stands down for an opening roll only: its own slide draws the column
   * below its place, and a body growing past that offset would overlap what follows.
   * A closing roll writes no position of its own, so the follow keeps paying the
   * host's pin back — otherwise a tool row arriving while a thinking row glides shut
   * lands in one frame.
   */
  isOpening(): boolean
}

/**
 * What the follow reads off the send flight: whether the reader's message is
 * still taking its place, so the slide stands down exactly while the entrance
 * reads the row's own box.
 */
export interface ChatSendHandle {
  isEntering(): boolean
}

/** A feature main module's `install`. */
export type FeatureInstall = (ctx: HostContext, ui: Ui) => (() => void) | void

/** A feature: its manifest joined to its installer. */
export interface Feature extends FeatureManifest {
  install: FeatureInstall
}

/** What a feature's install sees of the shared registry. */
export interface Ui {
  chatFold?: ChatFoldHandle
  chatSend?: ChatSendHandle
}

/** The sodium rewrite: the host's costly style rules, rewritten to read attributes this plugin keeps. */

import { subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { createSodiumEngine } from './sodium-engine'

/*
 * Ported from dsh-claude-style's sodium (MIT, see NOTICE.md).
 *
 * The host's chat gap rules are compound sibling selectors over `:is`/`:not`/`:has`
 * (`ChatView.module.css`), and a browser re-evaluates them for every element they
 * could apply to. This rewrites those rules in place to read an attribute the
 * page keeps true, and keeps that attribute true from the flow's own children.
 *
 * Upstream puts it behind an experimental switch that starts undecided: while
 * undecided, every look at the page is a survey, and the first look that finds a
 * listed rule turns the switch on. This plugin ships no settings page, so there
 * is no switch to read and the answer is the survey's: it rewrites what the table
 * recognizes and leaves every rule it does not recognize exactly as the host
 * wrote it.
 *
 * The rewrite fails closed. A rule whose selector is not shaped the way the table
 * expects is left alone; a sheet that cannot be reached keeps its rules; a sheet
 * that disappears is reported once and the rewrite stands down for it. Nothing
 * is rewritten that a `restore` cannot put back.
 *
 * shortcut: no switch and no settings row; upgrade when this plugin grows a
 *   preferences surface and a reader wants the host's own rules back.
 */

/**
 * Install the rewrite.
 *
 * @returns the teardown, which puts every rewritten rule back.
 */
export function install() {
  const engine = createSodiumEngine()
  engine.start()
  // A sheet injected again is a new object carrying none of the rewrite, and a
  // sheet taken away takes its rules with it.
  const stopHead = subscribeMutations(document.head, { childList: true, subtree: true }, () => {
    engine.refresh()
  })
  return () => {
    stopHead()
    engine.stop()
  }
}

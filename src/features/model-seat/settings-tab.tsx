import * as React from 'react'
import type { SettingsKit } from './seat'
import type { MotionSettings } from '../../core/switches'
import { SEAT_ROWS, SWITCHES, depthOf, rowShown } from './seat'

/**
 * This plugin's switches as a page of the host's own settings dialog.
 *
 * The host's settings page opens no tab registry of its own, but it does open
 * one seat for plugin pages — `settings.plugins.tab`, the tabs under "Plug-in
 * views" — and a plugin stands there the same way it stands anywhere else:
 * `slots.register`. That is where these rows belong, and it is the one place
 * that stays reachable when the composer's model seat is handed back to the
 * host.
 *
 * The component draws what the seat's panel draws: the seat's own rows first
 * (the picker, its slider, the slider's accent), then the motion switches.
 */

/** What `inject` hands this page. */
export interface SettingsTabKit {
  settings: SettingsKit
}

/**
 * One switch: a label, an optional hint, and the box.
 *
 * @param props.item - the row.
 * @param props.depth - how far under its parent it sits.
 * @param props.settings - the switches as they stand.
 * @param props.toggle - write one switch.
 */
function SwitchRow(props: {
  item: { key: keyof MotionSettings, label: string, hint?: string }
  depth: number
  settings: MotionSettings
  toggle(key: keyof MotionSettings): void
}) {
  return (
    <label className="dsh-smooth-chat-switch" data-switch={props.item.key} data-depth={props.depth}>
      <span className="dsh-smooth-chat-switch-text">
        <span className="dsh-smooth-chat-switch-label">{props.item.label}</span>
        {props.item.hint !== undefined && <span className="dsh-smooth-chat-switch-hint">{props.item.hint}</span>}
      </span>
      <input
        type="checkbox"
        checked={props.settings[props.item.key]}
        onChange={() => props.toggle(props.item.key)}
      />
    </label>
  )
}

/**
 * The page.
 *
 * @param props - the kit `inject` built.
 */
export function MotionSettingsTab(props: SettingsTabKit) {
  const [settings, setSettings] = React.useState<MotionSettings>(() => props.settings.read())
  React.useEffect(() => props.settings.subscribe(setSettings), [props.settings])
  const toggle = (key: keyof MotionSettings) => {
    const next = { ...settings, [key]: !settings[key] }
    setSettings(next)
    props.settings.write({ [key]: next[key] })
  }
  return (
    <div className="dsh-smooth-chat-settings-page">
      {SEAT_ROWS.map(item => (!rowShown(SEAT_ROWS, item, settings) ? null : (
        <SwitchRow key={item.key} item={item} depth={depthOf(SEAT_ROWS, item)} settings={settings} toggle={toggle} />
      )))}
      {SWITCHES.map(item => (
        <SwitchRow key={item.key} item={item} depth={0} settings={settings} toggle={toggle} />
      ))}
    </div>
  )
}

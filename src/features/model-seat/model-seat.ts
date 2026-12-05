import type { HostContext } from '@dsh-smooth-chat/engine/host'
import type { Ui } from '../../core/feature'
import type { ModelDirectoriesService, ModelSelection, SessionsService, SlotHandle, SlotsService } from '../../contracts/slots'
import { ModelSeat } from './seat'
import type { SeatKit } from './seat'
import { motionSettingsKit, readMotion, subscribeMotion } from '../../core/switches'
import { MotionSettingsTab } from './settings-tab'
import { thirdPartyHoldsSeat } from './seat-ledger'

/** The seat the host puts its own model button in; this entry stands in the same one. */
const MODEL_SEAT = 'conversation.input.model'
/** The locale namespace this entry's text is bound to. */
const LOCALE_NAMESPACE = 'dsh-smooth-chat'
/**
 * The host's one seat for plugin pages: the tabs under 'Plug-in views' in its
 * settings dialog. A plugin stands here the same way it stands anywhere else,
 * and it is the only place that stays reachable when the composer's model seat
 * is handed back to the host.
 */
const PLUGIN_TAB = 'settings.plugins.tab'

/**
 * The composer's model seat and this plugin's switches, as one entry.
 *
 * The switches live in two places, and both are needed. The seat's own panel
 * carries them beside the catalog, which is where a reader changes them while
 * they work; the host's settings dialog carries a page of their own, which is
 * what survives turning the seat back over to the host.
 */
export function install(ctx: HostContext, _ui: Ui) {
  // Without the seat registry or the catalog there is nothing to stand in: the
  // plugin's motion keeps working, only its panel is absent.
  if (typeof ctx.inject !== 'function') return
  /**
   * The seat this install holds. The host's fiber releases what a scope made; a
   * registration's own handle is the only thing that says the seat is back, so
   * it is kept here and given back explicitly — a teardown must not depend on
   * how a host happens to clean a scope.
   */
  let held: SlotHandle | null = null
  /** Registers the entry again after the seat was handed back; null until the scope is there. */
  let standIn: (() => SlotHandle) | null = null
  /** The settings page's own place in the host's dialog. */
  let tab: SlotHandle | null = null
  /** The scope the seat registry lives in, read again when a switch turns it back on. */
  let seatScope: { get(name: string): unknown } | null = null
  const fiber = ctx.inject(['slots', 'modelDirectories'], (scope) => {
    seatScope = scope as unknown as { get(name: string): unknown }
    const slots = scope.get('slots') as SlotsService | undefined
    const models = scope.get('modelDirectories') as ModelDirectoriesService | undefined
    if (slots === undefined || slots === null || models === undefined || models === null) return
    standIn = () => slots.register({
        name: MODEL_SEAT,
        locale: LOCALE_NAMESPACE,
        // LOWER wins the seat and is the one drawn; the host's own model button
        // stands at 0, and a second single entry at the same priority throws
        // ("register at a different priority to shadow it"). -1 is what makes
        // this a replacement rather than a runtime error.
        priority: -1,
        children: {
          [MODEL_SEAT + '.label']: { kind: 'single', scope: 'session', inline: true },
          [MODEL_SEAT + '.options']: { kind: 'list', scope: 'session' },
        },
        inject: (sessionId: string): Record<string, unknown> => {
          const directory = models.directoryFor(sessionId)
          const sessions = scope.get('sessions') as SessionsService | undefined
          const available = sessions === undefined || sessions === null
            ? true
            : sessions.subagentAddress(sessionId) === undefined
          const kit: SeatKit = {
            available,
            directory,
            load: () => { if (available) directory.load().catch(() => {}) },
            resolveText: (text: unknown) => (typeof text === 'string' ? text : String(text ?? '')),
            select: (selection: ModelSelection) => (available ? directory.select(selection) : Promise.resolve(undefined)),
            settings: motionSettingsKit,
          }
          // The catalog is asked for once per session, at the seat's own mount.
          if (available) directory.load().catch(() => {})
          return kit as unknown as Record<string, unknown>
        },
    }, ModelSeat as never)
    slots.inject(MODEL_SEAT, () => {
      if (!readMotion().modelPicker) return
      // Another plugin standing in this seat at a priority of its own wins it:
      // the theme package yields there for the same reason (seat-ledger.ts) —
      // a second entry would shadow it, and the reader installed that plugin
      // on purpose.
      if (thirdPartyHoldsSeat(slots)) return
      held = standIn?.() ?? null
    })
    // The switches keep a home of their own: the host's settings dialog,
    // where a plugin page is a tab. Without it, turning the seat switch off
    // would take the only way to turn it back on.
    slots.inject(PLUGIN_TAB, () => {
      tab = slots.register({
        name: PLUGIN_TAB,
        id: 'dsh-smooth-chat',
        order: 20,
        label: () => 'dsh-smooth-chat',
        locale: LOCALE_NAMESPACE,
        inject: () => ({ settings: motionSettingsKit }),
      }, MotionSettingsTab as never)
    })
  })
  /**
   * The switch is the seat itself: turning it off hands the seat back, so the
   * host draws its own model button again and anything a third party injected
   * there stays reachable. Turning it on stands this plugin in the seat again.
   */
  const apply = (on: boolean) => {
    if (!on) {
      held?.release()
      held = null
    } else if (held === null) {
      const slots = seatScope?.get('slots') as SlotsService | undefined
      if (slots !== undefined && slots !== null && thirdPartyHoldsSeat(slots)) return
      held = standIn?.() ?? null
    }
  }
  const stopListening = subscribeMotion((next) => apply(next.modelPicker))
  return () => {
    stopListening()
    held?.release()
    held = null
    tab?.release()
    tab = null
    standIn = null
    fiber?.dispose()
  }
}

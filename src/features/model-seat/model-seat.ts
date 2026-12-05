import type { HostContext } from '@dsh-smooth-chat/engine/host'
import type { Ui } from '../../core/feature'
import type { ModelDirectoriesService, ModelSelection, SessionsService, SlotHandle, SlotsService } from '../../contracts/slots'
import { ModelSeat } from './seat'
import type { SeatKit } from './seat'
import { motionSettingsKit, readMotion, subscribeMotion } from './settings'

/** The seat the host puts its own model button in; this entry stands in the same one. */
const MODEL_SEAT = 'conversation.input.model'
/** The locale namespace this entry's text is bound to. */
const LOCALE_NAMESPACE = 'dsh-smooth-chat'

/**
 * The composer's model seat and this plugin's switches, as one entry.
 *
 * The host's settings page opens no extension point (there is no tab registry,
 * no contribution table), so the switches cannot live there. They live where
 * the model does: the seat the reader already opens to change models, whose
 * panel has two pages — the catalog, and the switches.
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
  const fiber = ctx.inject(['slots', 'modelDirectories'], (scope) => {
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
    slots.inject(MODEL_SEAT, () => { if (readMotion().modelPicker) held = standIn?.() ?? null })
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
      held = standIn?.() ?? null
    }
  }
  const stopListening = subscribeMotion((next) => apply(next.modelPicker))
  return () => {
    stopListening()
    held?.release()
    held = null
    standIn = null
    fiber?.dispose()
  }
}

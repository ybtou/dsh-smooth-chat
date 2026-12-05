/**
 * The host's slot service, as far as this plugin stands in it.
 *
 * The host renders every seat of its interface through a slot registry: an
 * entry names the seat (`conversation.input.model` is the composer's model
 * button), declares how its children are shaped, and hands the component a
 * per-session kit through `inject`. A plugin stands in a seat with `inject`,
 * which is the supported way in — the host's own model button is registered the
 * same way, so a replacement sits exactly where it sat.
 *
 * Only what a registration is written against is declared here: the host's
 * service carries far more, and a guessed shape would break silently.
 */

/** One entry's props: the kit `inject` built, the slot's own props and the locale seat. */
export type SlotComponent<P> = (props: P) => unknown

/** How one of a slot's children is declared: a single seat, or a list of them. */
export type SlotChildDeclaration =
  | { kind: 'single', scope: 'session' | 'global', inline?: boolean }
  | { kind: 'list', scope: 'session' | 'global' }

/** What `register` takes. */
export interface SlotRegistration {
  /** The seat this entry stands in; the same key the caller injected at. */
  name: string
  /** A list slot names each entry by its id; a single slot lets the seat decide. */
  id?: string
  /** The entry's word in a list (the host resolves a function per locale). */
  label?: string | (() => string)
  /** Where the entry stands among its slot's entries: lower first. */
  order?: number
  /** The locale namespace the entry's text is bound to. */
  locale: string
  /** The children this entry renders through the host's renderer. */
  children?: Record<string, SlotChildDeclaration>
  /** Builds the per-session kit the component receives. */
  inject: (sessionId: string) => Record<string, unknown>
  /**
   * Where this entry stands among the seat's registrations: LOWER wins and is
   * the one drawn; the host's own entry stands at 0. Registering a second
   * single entry at the same priority throws (the host's error: "register at a
   * different priority to shadow it"), so a replacement must name a lower one.
   */
  priority?: number
}

/** The seat a registration was taken at: `release` gives it back. */
export interface SlotHandle {
  release(): void
}

/** The host's slot service, narrowed to what an entry registration needs. */
export interface SlotsService {
  /** Take one place in a seat; the factory registers the entry that fills it. */
  inject(key: string, factory: () => SlotHandle | void): void
  /** Register the entry; the returned handle releases the seat. */
  register(registration: SlotRegistration, component: SlotComponent<never>): SlotHandle
  /** The entries that win one seat, highest priority first. */
  entriesOfSlot(key: string): { options: { priority?: number, id?: string } }[]
}

/** The provider group the host's own API key serves; it leads the first level. */
export const OFFICIAL_MODEL_GROUP = 'deepseek-official'

/** The provider group the signed-in account serves; it leads when the key route is empty. */
export const ACCOUNT_MODEL_GROUP = 'deepseek-account'

/** One model as the host's catalog lists it. */
export interface ModelEntry {
  id: string
  name: string
  description?: string
  provider?: string
  /**
   * How this model reasons, in the host's own shape: the default effort and the
   * levels it offers, each with the name the adapter gave it. A model that
   * declares none reasons without levels, and gets no effort control.
   */
  reasoning?: {
    defaultEffort?: string
    efforts: { id: string, name: string }[]
  }
}

/** The catalog row type the ported helpers name. */
export type HostModelEntry = ModelEntry

/** The catalog group type the ported helpers name. */
export type HostModelGroup = ModelGroup

/** One provider group of the catalog. */
export interface ModelGroup {
  /** The provider id. This — not a display name — is what a selection sends. */
  id: string
  /** The provider display word; the id stands in when the host names none. */
  name?: string
  models: ModelEntry[]
}

/** What the catalog holds right now. */
export interface ModelCatalogSnapshot {
  groups: ModelGroup[]
  current: { provider: string, model: string, reasoningEffort?: string } | null
  status?: string
  /** Why the last selection failed, while it stands. */
  error?: { code: string, message: string } | null
}

/** A selection the host can apply. */
export interface ModelSelection {
  provider: string
  model: string
  reasoningEffort?: string
}

/** What a selection answers: the same shape the host's own control reads. */
export type ModelSelectResult = { ok: true } | { ok: false, error: { code: string, message: string } } | void

/** One session's model directory. */
export interface ModelDirectory {
  /** The catalog, as a snapshot source the component subscribes to. */
  store: {
    getSnapshot(): ModelCatalogSnapshot
    subscribe(listener: () => void): () => void
    update(recipe: (draft: ModelCatalogSnapshot) => void): void
  }
  /** Make sure the catalog has loaded. */
  load(): Promise<ModelCatalogSnapshot>
  /** Apply a selection; the host's own toast reports a failure. */
  select(selection: ModelSelection): Promise<ModelSelectResult>
}

/** The service that hands out a directory per session. */
export interface ModelDirectoriesService {
  directoryFor(sessionId: string): ModelDirectory
}

/** The sessions service, narrowed to what a seat asks it. */
export interface SessionsService {
  /** Non-undefined for an addressed subagent session, where model selection is refused. */
  subagentAddress(sessionId: string): unknown
}

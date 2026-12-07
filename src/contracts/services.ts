/**
 * The host client services this plugin reads, typed to the fields it actually
 * uses.
 *
 * Upstream carries a 25KB contract covering every host service (accounts,
 * workspaces, inventories, bundles). This plugin needs the chat ones: which
 * session is shown, that session's chat target, and the snapshot the target
 * publishes — turns, steps, blocks and the running call.
 *
 * A host that renames a service is answered in engine/host-services.ts, so no
 * feature ever names one.
 *
 * shortcut: only the fields read today are declared; upgrade when a feature
 *   needs more of the snapshot and add the field here, not a cast.
 */

/** A service bag: the host's plugin context answers service names with values. */
export interface HostServiceLookup {
  get(name: string): unknown
}

/** A projection the host keeps for a session: one session's settled statistics. */
export interface HostSnapshotSource<Snapshot> {
  getSnapshot(): Snapshot | null
}

/** One session's average time to first token, summed over the steps that reported one. */
export interface HostSessionStatsProjection extends HostSnapshotSource<unknown> {
  /** Total time to first token across those steps, in milliseconds. */
  ttftMs: number
  /** How many steps reported a first token; nothing to average at zero. */
  ttftSteps: number
}

/** One block of an assistant step: reasoning, the answer's text, or a call. */
export interface HostChatBlock {
  kind: string
}

/** One step of a turn, keyed by kind as the host stores it. */
export interface HostStep {
  data: Map<string, { blocks: HostChatBlock[] }>
}

/** One turn of the transcript. */
export interface HostTurn {
  /** Turn number, ascending with the conversation. */
  turn: number
  /** `open` while the model still owns the turn. */
  status: string
  /** When the turn began, as the host records it. */
  start?: { time: number }
  steps: HostStep[]
}

/** The loaded window of a session's chat: its turns and what each turn is doing. */
export interface HostChatSnapshot {
  timeline: { turns: Map<number, HostTurn> }
}

/** A call still in flight, as the host reports it. */
export interface HostRunningCall {
  name: string
  args?: unknown
}

/** One session's chat target: what its chat view reads, published for subscribers. */
export interface HostChatTarget extends HostSnapshotSource<HostChatSnapshot> {
  /** The call the model has open right now, or null between calls. */
  runningCall?: HostRunningCall | null
}

/** One session as the host's session service binds it. */
export interface HostSession {
  id: string
}

/** The session list and the binding each session's chat is read through. */
export interface HostSessionsService {
  binding(sessionId: string): { session?: HostSession } | undefined | null
}

/** The session the shell shows. */
export interface HostUiSessionService {
  current?: { value?: { key?: string } }
}

/** The conversation service: each session's targets, by name. */
export interface HostUiConversationService {
  binding(sessionId: string): { target(name: string): HostChatTarget | null }
}

/** One entry the client slot registry holds: the component its owner dispatches. */
export interface HostSlotEntry {
  /** The component the slot dispatches; a plugin that replaces it takes that row. */
  component: unknown
  /** How the entry registered; `key` is the cell a keyed slot dispatches. */
  options?: { key?: string, priority?: number } | undefined
}

/**
 * The client slot registry: the components the chat flow dispatches its rows to.
 *
 * A keyed slot dispatches by `key`, so a plugin reads the occupant of one cell and
 * writes its own component over it; the host renders whatever stands there now.
 */
export interface HostSlotsService {
  entries(name: string): readonly HostSlotEntry[]
  /** Told when a slot's entries changed; absent on a host that publishes no such signal. */
  subscribe?(name: string, notify: () => void): () => void
}

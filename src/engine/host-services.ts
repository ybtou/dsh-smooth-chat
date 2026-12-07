/**
 * The host's client services, each read here once: a feature asks for what it
 * does with a service, never for the service's name, so a host that renames one
 * is answered here.
 *
 * Every accessor answers null when the service is absent — an older host, or a
 * host with that seat taken away — and every caller falls back to what the DOM
 * says. That is what keeps one build serving 0.2.2-rc.5 through 0.2.3.
 */

import type { HostChatSnapshot, HostChatTarget, HostServiceLookup, HostSessionStatsProjection, HostSlotsService, HostSessionsService, HostUiConversationService, HostUiSessionService } from '@dsh-smooth-chat/contracts/services'

/** The plugin context bound at install: the only way to a host service. */
let lookup: HostServiceLookup | null = null

/**
 * Bind the host context every accessor below reads.
 *
 * @param ctx - the plugin context the host handed the feature install.
 */
export function bindHostServices(ctx: HostServiceLookup | null | undefined) {
  lookup = ctx ?? null
}

/**
 * The selected session id, as the host publishes it.
 *
 * @returns the id, or null while the shell shows no session or the service is absent.
 */
export function currentSessionId(): string | null {
  const key = hostUiSession(lookup)?.current?.value?.key
  return typeof key === 'string' ? key : null
}


/**
 * One session's chat target: the loaded window's turns, as its chat view reads them.
 *
 * @param sessionId - the session whose chat is wanted.
 * @returns the target, or null while the host publishes none for it.
 */
export function findChatTarget(sessionId: string): HostChatTarget | null {
  const conversation = lookup?.get('uiConversation') as HostUiConversationService | undefined
  const sessions = hostSessions(lookup)
  if (!conversation || !sessions?.binding(sessionId)) return null
  return conversation.binding(sessionId).target('chat') ?? null
}

/**
 * A target's snapshot, or null while the target is absent.
 *
 * @param target - the chat target to read.
 * @returns the snapshot the target publishes now.
 */
export function hostSnapshot(target: HostChatTarget | null | undefined): HostChatSnapshot | null {
  return typeof target?.getSnapshot === 'function' ? target.getSnapshot() : null
}

/**
 * One session's settled statistics. The host ships this as a projection named
 * by its own UI (StatsPills.tsx calls itself the fallback for assemblies that
 * lack it), so an assembly without it answers null and the margin falls back
 * to its own floor.
 *
 * @returns the projection, or null while the host publishes none.
 */
export function sessionStats(): HostSessionStatsProjection | null {
  const stats = lookup?.get('sessionStats') as HostSessionStatsProjection | undefined
  return typeof stats?.getSnapshot === 'function' ? stats : null
}

/** The session list, and the binding each session's chat is read through. */
function hostSessions(from: HostServiceLookup | null | undefined): HostSessionsService | null {
  const sessions = from?.get('sessions') as HostSessionsService | undefined
  return sessions ?? null
}

/** The shown session's own state: which session it is. */
function hostUiSession(from: HostServiceLookup | null | undefined): HostUiSessionService | null {
  const uiSession = from?.get('uiSession') as HostUiSessionService | undefined
  return uiSession ?? null
}

/**
 * The client slot registry: what the chat flow dispatches its rows through.
 *
 * @returns the registry, or null on a host that carries none.
 */
export function hostSlots(): HostSlotsService | null {
  const slots = lookup?.get('slots') as HostSlotsService | undefined
  return slots ?? null
}

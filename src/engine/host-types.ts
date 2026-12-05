/**
 * The shapes the host access surface shares: the client context `apply`
 * receives and the fibers `inject` returns (D3).
 */

/** The host's client context (cordis), handed to `apply` and to every feature; service shapes are the host's own (D3). */
export interface HostContext {
  readonly fiber?: { entry?: { id?: unknown } }
  /** A service by name, or undefined when the host carries none (D12). */
  get(name: string): HostValue
  /** Listen to a context event (`connection/reset`); the function it returns stops listening. */
  on?(name: string, listener: () => void): () => void
  /** Run `effect` now; the function it returns runs when the context is disposed. */
  effect(effect: () => () => void, label?: string): void
  /** Run `callback` in a scope once every named service exists; a host without it has no late services. */
  inject?(names: string[], callback: (scope: HostContext) => void): HostFiber
}

/** A value the skin reaches without a name: wide on purpose, so a host is never narrowed by a guessed shape. */
export type HostValue = any

/** The scope `inject` opened: disposing it runs the effects registered in it. */
export interface HostFiber {
  dispose(): void
}

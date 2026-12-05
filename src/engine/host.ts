/**
 * The engine's host access surface, kept as one import path for every feature:
 * the element seats (./host-seats), with the shared shapes in ./host-types (D3).
 */
export type { HostContext, HostFiber } from './host-types'
export * from './host-seats'

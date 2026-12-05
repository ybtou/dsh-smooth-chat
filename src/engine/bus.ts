/**
 * Shared mutation/size observation (D40). Small mutation batches dispatch before paint;
 * large batches use 8ms deferred slices except `beforePaint` subscribers.
 * Recreated `afterHost` ResizeObservers preserve host-before-skin callback order (D74).
 *
 * The table the subscriptions live in, the observer attached to it, the routing
 * of one batch and the per-selector registries each sit in their own module
 * under `bus/`; this file is the name the features import.
 */

export { observeSize, observeSizeGroup } from './size-bus'
export type { SizeGroup } from './size-bus'

export { subscribeMutations } from './bus/subscriptions'
export { batchAdditions } from './bus/additions'
export { observeMatches } from './bus/matches'
export type { MatchList } from './bus/matches'
export { observeMarker } from './bus/marker'
export type { MarkerList } from './bus/marker'
/**
 * The subscription table the bus's modules share. It holds no behaviour: the
 * observer that attaches to these targets lives in `subscriptions.ts`, the
 * routing that hands records to them in `dispatch.ts`.
 */

export interface MutationOptions {
  childList?: boolean
  characterData?: boolean
  characterDataOldValue?: boolean
  /** Attribute changes; `attributeFilter` alone implies them, as MutationObserver has it. */
  attributes?: boolean
  attributeFilter?: string[]
  attributeOldValue?: boolean
  subtree?: boolean
  /** Leave out the skin's own quiet writes (skin().quiet): they are no page change. */
  skipQuiet?: boolean
  /** Run even in large batches when the callback writes state required by the same frame's paint. */
  beforePaint?: boolean
}

export interface MutationSubscription {
  target: Node
  options: MutationOptions
  callback: (records: MutationRecord[]) => void
}

/** Every mutation subscription, in the order they were made. */
export const mutationSubscriptions: MutationSubscription[] = []
/** Set form keeps liveness checks out of per-record array scans. */
export const mutationSubscriptionSet = new Set<MutationSubscription>()
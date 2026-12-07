import { createElement, useMemo } from 'react'
import type { ComponentType } from 'react'
import { hostSlots } from '@dsh-smooth-chat/engine/host-services'
import type { HostChatBlock } from '@dsh-smooth-chat/contracts/services'
import { wrapSlotKey } from './slot-patch'
import { completeRunningBlocks } from './table-tail'

/** The slot holding the chat rows. */
const NODE_SLOT = 'conversation.chat.node'
/** The cell the flow dispatches an assistant step to. */
const STEP_KEY = 'assistant-step'

/** What this feature reads off the props the host hands a Chat node renderer. */
interface ChatNodeProps {
  node?: { data?: { blocks?: readonly HostChatBlock[], status?: string } }
}

/**
 * Complete the header row of a table the answer is still writing (table-tail).
 *
 * The host renders the tail of a streaming answer from the raw text every batch,
 * so a table's header row is a paragraph until its delimiter row arrives, and the
 * reader watches `| a | b |` for as long as the answer pauses there.
 *
 * The row itself stays the host's: this hands its own view the same props with the
 * text blocks completed, so process folding, images, file mentions and the stopped
 * state all keep working, and turning the feature off restores that exact component.
 */
export function install() {
  const slots = hostSlots()
  if (slots === null) return

  return wrapSlotKey(
    slots,
    NODE_SLOT,
    STEP_KEY,
    (original) => {
      const Original = original as ComponentType<ChatNodeProps>
      /** The host's own view, handed the same props with the table tails completed. */
      function TableTail(props: ChatNodeProps) {
        const node = useMemo(() => {
          const data = props.node?.data
          const blocks = data?.blocks
          if (data === undefined || blocks === undefined) return props.node
          const completed = completeRunningBlocks(blocks, data.status ?? '')
          if (completed === blocks) return props.node
          return { ...props.node, data: { ...data, blocks: completed } }
        }, [props.node])
        return createElement(Original, { ...props, node })
      }
      return TableTail
    },
  )
}

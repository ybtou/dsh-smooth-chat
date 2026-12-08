/**
 * Host-owned DOM contract (D3), as dsh 0.2.2-rc.5 through 0.3.0 ship it:
 * hashed class names and localized text are excluded, every literal below was
 * read off the host's own client bundles.
 */

/* ---------- the chat area ---------- */

/** The chat column. */
export const CHAT_FLOW_SELECTOR = '[data-chat-flow]'
/**
 * On every row of a turn's process: all of a running turn's rows, and once the
 * turn ends, every row but its answer, whether or not the turn stands folded.
 */
export const TURN_PROCESS_MEMBER_ATTRIBUTE = 'data-turn-process-member'
/**
 * On a flow row while the turn's process is folded. The host writes it on every
 * member row from one expression (`processHidden` in the chat bundle's ChatNode
 * seat) and removes it from all of them when the turn's row is opened, so the drop
 * is the moment the rows become visible again.
 */
export const TURN_PROCESS_HIDDEN_ATTRIBUTE = 'data-turn-process-hidden'
/** One thinking row; its phase is its data-state attribute. */
export const THINK_ROW_SELECTOR = '[data-variant="think"]'
/**
 * The rendered reasoning text inside a thinking row, whatever the host's body
 * wrapper is called: the module slides it inside the window it gives that body.
 */
export const REASONING_TEXT_SELECTOR = '[data-markdown-variant]'
/**
 * The phase of a thinking row or a tool call's own view (the page's phase is
 * `data-phase`, D3); `running` while that piece of work is under way.
 */
export const ROW_PHASE_ATTRIBUTE = 'data-state'
/** The phase value while the model is still thinking, or a call is still running. */
export const RUNNING_STATE = 'running'
/** The markdown layer marks the container with this while an assistant message streams. */
export const STREAMING_SELECTOR = '[data-streaming]'
/** The same contract as an attribute name: the reveal watches it appearing and going. */
export const STREAMING_ATTRIBUTE = 'data-streaming'
/**
 * TextShimmer's swept element: while it is attached, that piece of content
 * is still moving.
 */
export const SHIMMER_ATTRIBUTE = 'data-shimmer'
/** The shimmer attribute in selector form. */
export const SHIMMER_SELECTOR = `[${SHIMMER_ATTRIBUTE}]`
/** The chat column's scroller; the host hangs its own follow off it. */
export const CONVERSATION_SCROLL_SELECTOR = '[data-conversation-scroll]'
/** Present while the host's follow is on; its absence is how the follow reads as off. */
export const FOLLOWING_TAIL_SELECTOR = '[data-chat-following-tail]'
/** How close to the end counts as reading the tail: the host's own threshold. */
export const FOLLOW_THRESHOLD_PX = 25
/**
 * The live turn's status line, the host's "deep diving" row: the chat flow's
 * last row while the session runs, with its own label and ticking clock.
 */
export const CHAT_RUNNING_SELECTOR = '[data-chat-running]'
/** The composer area: a pointer or key inside it is the reader typing, not taking the scroll over. */
export const COMPOSER_SELECTOR = '[data-composer-seat]'
/** The card the input sits in; the send flight lifts a copy of the whole card. */
export const COMPOSER_CARD_SELECTOR = '[data-composer-card]'
/** The draft's own scroll area inside that card. */
export const COMPOSER_SCROLL_SELECTOR = '[data-input-scroll]'
/** The composer's editable surface (contenteditable); the caret motion is drawn for it. */
export const COMPOSER_INPUT_SELECTOR = '[data-composer-input]'
/**
 * The seat's plain field: a question card's answer box, and any other textarea
 * the host lays inside the composer seat. It has no contenteditable, so the
 * caret there is measured through a mirror instead of a range.
 */
export const COMPOSER_TEXTAREA_SELECTOR = '[data-composer-seat] textarea'
/**
 * Host composition state. Never move focus or rewrite selection while set:
 * doing so cancels uncommitted input in the contenteditable editor.
 */
export const COMPOSER_COMPOSING_ATTRIBUTE = 'data-composer-composing'
/** The echo bubble the host mounts the moment a submission goes through. */
export const SUBMISSION_ECHO_SELECTOR = '[data-submission-echo]'
/**
 * The bubble the host draws around a reader's message, marked on the bubble
 * itself: the reader's own message is told from the answer's without its text.
 */
export const MESSAGE_BUBBLE_SELECTOR = '[data-message-bubble]'
/**
 * The key of the chat node a flow row renders, the same key the loaded
 * timeline's node carries: how a row is matched to its node.
 */
export const CHAT_NODE_KEY_ATTRIBUTE = 'data-chat-node-key'
/** The host puts this on every process group. */
export const PROCESS_GROUP_SELECTOR = '[data-step-process]'
/** The host puts this on every process group's body. */
export const PROCESS_BODY_SELECTOR = '[data-step-process-body]'
/** The content layer inside a process group's body; that layer is the one that scrolls. */
export const PROCESS_CONTENT_SELECTOR = '[data-step-process-content]'
/** On a process group's root while this tier does not cap the body (detailed, fully expanded). */
export const PROCESS_EXPANDED_MODE_ATTRIBUTE = 'data-group-expanded-mode'
/**
 * On the chat column while the host animates its own folds: under the next-input
 * collapse timing, while a turn runs and shortly after. There the host rolls a
 * process group's body shut itself, unless the system asks for reduced motion.
 */
export const CHAT_MOTION_SCOPE_SELECTOR = '[data-chat-motion]'
/** On every chat row: the turn the row belongs to. */
export const CHAT_TURN_ATTRIBUTE = 'data-chat-turn'
/** On a settled user row; the submission hold keys on its arrival. */
export const USER_ROW_KIND = 'user'
/** The kind attribute itself, whose values say what a flow row is. */
export const FLOW_KIND_ATTRIBUTE = 'data-chat-flow-kind'
/** The kind of an assistant step's row: its thinking or its output. */
export const ASSISTANT_STEP_KIND = 'assistant-step'
/**
 * One row of a process group's body: a flow item mounted in the body's content
 * layer as the step it stands for arrives. The host adds these to a body that
 * already stands, so an addition here is one new row rather than a new group.
 */
export const PROCESS_ROW_SELECTOR = `${PROCESS_CONTENT_SELECTOR} > [${FLOW_KIND_ATTRIBUTE}]`
/**
 * One tool call's row; a nested sub-call's row carries it too.
 *
 * A sub-call row is a `[data-chat-call-id]` row inside another one. The host
 * marks the list itself with `data-subcalls` for an ordinary tool card, but a
 * program call (`classifyTool === 'code'`, 0.2.3-alpha.3) nests its rows in an
 * unmarked wrapper, and a row the host has unmounted no longer matches a
 * selector that names its parent at all — so the nesting is what tells it.
 */
export const CHAT_CALL_ID_ATTRIBUTE = 'data-chat-call-id'
/** The list an ordinary tool card holds its sub-calls in. */
export const SUBCALLS_SELECTOR = '[data-subcalls]'
/**
 * The assistant step outside the turn's process. A running turn marks its answer
 * as a process member too, so this matches the process-closing answer only after the turn ends.
 */
export const TURN_PROCESS_ANSWER_SELECTOR = `[${FLOW_KIND_ATTRIBUTE}="${ASSISTANT_STEP_KIND}"]:not([${TURN_PROCESS_MEMBER_ATTRIBUTE}])`
/** Which part of an assistant step a row holds: the host splits a step into its thinking and its output. */
export const CHAT_GROUP_PART_ATTRIBUTE = 'data-chat-group-part'
/** The part that carries the model's thinking rather than its answer. */
export const CHAT_GROUP_PART_REASONING = 'reasoning'
/**
 * The answer's own row: an assistant step that is not the reasoning part.
 * A live turn counts its answer into the process too, so the answer is named by
 * the part that is not the reasoning one — the row the reader reads.
 */
export const CHAT_ANSWER_ROW_SELECTOR = `[${FLOW_KIND_ATTRIBUTE}="${ASSISTANT_STEP_KIND}"]:not([${CHAT_GROUP_PART_ATTRIBUTE}="${CHAT_GROUP_PART_REASONING}"])`

/** The flow rows the reader's own words land in: a sent message, and the echo of one being sent. */
export const CHAT_READER_MESSAGE_ROW_SELECTOR = `[${FLOW_KIND_ATTRIBUTE}="user"], ${SUBMISSION_ECHO_SELECTOR}`
/** A process group's header control. */
export const PROCESS_ACTIVITY_SELECTOR = 'button[data-process-activity]'
/** A fold: the host's DisclosureRow, and every other control that opens and closes something. */
export const DISCLOSURE_ROW_SELECTOR = '[data-disclosure-row]'
/**
 * A DisclosureRow that has a body to open; a row without one draws no chevron.
 * From 0.2.3-alpha.4 the host renders open DisclosureRows that are not expandable
 * (a Verbose-mode program call), so a press on one must not start a roll.
 */
export const DISCLOSURE_EXPANDABLE_SELECTOR = '[data-expandable="true"]'
/** Optional DisclosureRow wrapper; when present, the body is its sibling rather than the row's. */
export const DISCLOSURE_HEADER_SELECTOR = '[data-disclosure-header]'
/**
 * On a row the host lets the reader open and fold: present while it stands
 * open. A thinking row is folded when this is absent.
 */
export const EXPANDED_ATTRIBUTE = 'data-expanded'
export const FOLD_TOGGLE_SELECTOR = '[aria-expanded]'
/** Controls whose opening is skipped whole: a turn's header and its trigger notice. */
export const FOLD_SKIPPED_CONTROL_SELECTOR = '[data-turn-process], [data-turn-trigger]'

/* ---------- the frame around the chat ---------- */

/** The shown conversation column, and the session id it carries. */
export const CONVERSATION_SESSION_SELECTOR = '[data-phase="active"] [data-conversation-session]'
export const CONVERSATION_SESSION_ATTRIBUTE = 'data-conversation-session'
/** The page's own phase: `hero` before a session is chosen, `active` once one is shown. */
export const PHASE_ATTRIBUTE = 'data-phase'
/** Slot anchors delimit part-walk regions, avoiding document-wide queries (D3). */
export const SIDEBAR_SLOT_SELECTOR = '[data-slot="sidebar"]'
/** The host's own light/dark flip, written on `<body>`. */
export const DARK_THEME_ATTRIBUTE = 'data-ds-dark-theme'
/** Every untagged stylesheet in `<head>`: the host's claim sweep would otherwise take a sibling's. */
export const UNTAGGED_SHEET_SELECTOR = 'style:not([data-plugin])'

/** The flow kind a tool call row carries; a process group counts these as calls. */
export const TOOL_CALL_KIND = 'tool-call'

/** The header copies a summary stands in for: every direct child not hidden from assistive tech. */
export const PROCESS_HEADER_LABEL_SELECTOR = ':scope > :not([aria-hidden="true"])'

/** How the host's loader tags a sheet it injected: the owning package, and the sheet's path in it. */
export const PLUGIN_SHEET_OWNER_ATTRIBUTE = 'data-plugin'
export const PLUGIN_SHEET_PATH_ATTRIBUTE = 'data-plugin-css'
export const PLUGIN_STYLE_PATH_ATTRIBUTE = 'data-path'
export const PLUGIN_SHEET_SELECTOR = 'style[data-plugin]'

/** The flow's own slot and the node seat each flow child holds. */
export const CHAT_FLOW_SLOT_SELECTOR = '[data-slot="conversation.chat.flow"]'
export const CHAT_NODE_SELECTOR = '[data-slot="conversation.chat.node"]'
/** One mounted flow child, by the key the host gives it. */
export const FLOW_BLOCK_SELECTOR = '[data-chat-flow-key]'
/** A batch of steering messages the host admits under one claim. */
export const CHAT_STEERING_BATCH_SELECTOR = '[data-chat-steering-batch]'
/** An opening input that is still waiting to be admitted. */
export const PENDING_STEERING_SELECTOR = '[data-pending-steering]'
/** The flow kind a turn's process group row carries. */
export const TURN_PROCESS_ROW_KIND = 'turn-process'
/** The group part an assistant step carries when it is the answer rather than reasoning. */
export const CHAT_GROUP_PART_RESPONSE = 'response'

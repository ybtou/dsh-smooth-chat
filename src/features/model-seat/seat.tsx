import * as React from 'react'
import type { ModelCatalogSnapshot, ModelDirectory, ModelEntry, ModelGroup, ModelSelectResult, ModelSelection } from '../../contracts/slots'
import { EffortCard, EffortTrigger, useEffortReading } from './effort'
import { labelParts, modelBrand } from './brand'
import { releaseSwappingText, setSwappingText } from './swapping-text'

/**
 * The composer's model seat, drawn by this plugin.
 *
 * The host registers its own model button at `conversation.input.model`; this
 * entry stands in the same seat and draws its own control, so the reader finds
 * the model where it has always been rather than in a new corner. The catalog
 * and the selection come from the host's `modelDirectories` service — the same
 * one its own control drives — so nothing here keeps a second truth about which
 * model is in use.
 *
 * The panel is one surface with two pages: the catalog, and this plugin's own
 * motion switches. The host opens no extension point inside its settings page
 * (there is no tab registry), so the switches live where the model does.
 */

/** What `inject` hands this component: the session's directory and the seat's availability. */
export interface SeatKit {
  available: boolean
  directory: ModelDirectory
  load(): void
  resolveText(text: unknown): string
  select(selection: ModelSelection): Promise<ModelSelectResult>
  /** This plugin's switches, read and written through the same kit. */
  settings: SettingsKit
}

/** This plugin's own switches, as the panel reads them. */
export interface SettingsKit {
  read(): MotionSettings
  write(patch: Partial<MotionSettings>): void
  /** Hear every switch that moves; another surface may own the write. */
  subscribe(listener: (next: MotionSettings) => void): () => void
}

/** The switches the panel shows. Durations are the tokens'; these are the gates. */
export interface MotionSettings {
  /** New characters fade in as they stream. */
  reveal: boolean
  /** A message the reader sends flies from the composer to its row. */
  sendFlight: boolean
  /** Doors roll, and their bodies fade with the roll. */
  fold: boolean
  /** The stream slides the column instead of the host's own jump. */
  follow: boolean
  /** The composer's caret is drawn and glides. */
  caret: boolean
  /** Off-screen rows skip layout. */
  rowSkip: boolean
  /** A thinking row opens by itself while the model works. */
  reasoningAutoOpen: boolean
  /** This plugin draws the model seat; off hands it back to the host. */
  modelPicker: boolean
  /** The reasoning level sits beside the model, with its slider. */
  effortSlider: boolean
  /** The level wears the ladder's colour instead of the resting ink. */
  effortAccent: boolean
}

export const DEFAULT_MOTION: MotionSettings = {
  reveal: true,
  sendFlight: true,
  fold: true,
  follow: true,
  caret: true,
  rowSkip: true,
  reasoningAutoOpen: false,
  modelPicker: true,
  effortSlider: true,
  effortAccent: true,
}

/** The switches in the order the panel lists them. */
export const SWITCHES: { key: keyof MotionSettings, label: string, hint: string }[] = [
  { key: 'reveal', label: '新文字淡入', hint: '流式输出的字符逐个淡入' },
  { key: 'sendFlight', label: '消息飞出', hint: '发送后气泡从输入框飞到对话区' },
  { key: 'fold', label: '展开折叠动画', hint: '工具调用、上下文注入、思考行展开收起时滚动并淡入' },
  { key: 'follow', label: '流式平滑滚动', hint: '内容变长时列平滑滑到位，而不是一帧跳' },
  { key: 'caret', label: '光标滑动', hint: '输入框的光标跟随移动' },
  { key: 'rowSkip', label: '长会话优化', hint: '屏外的行跳过排版' },
  { key: 'reasoningAutoOpen', label: '思考自动展开', hint: '模型思考时自动打开思考行；关掉则保持折叠' },
]

/**
 * The seat's own rows, as the theme package lists them in its Composer tab:
 * one top-level switch and two children that fold with their parent. A child
 * is not drawn while its parent is off — the slider cannot be shown by a seat
 * that is not drawn, and the accent cannot be shown by a slider that is not.
 */
export const SEAT_ROWS: { key: keyof MotionSettings, label: string, hint?: string, parent?: keyof MotionSettings }[] = [
  { key: 'modelPicker', label: '重绘模型选择器' },
  { key: 'effortSlider', label: '推理等级滑块', hint: '在输入区工具栏显示推理等级按钮与调节滑块。', parent: 'modelPicker' },
  { key: 'effortAccent', label: '推理等级强调色', parent: 'effortSlider' },
]

/** How deep a row sits under its parent: 0 at the top level, 1 under it, 2 under that. */
export function depthOf(rows: typeof SEAT_ROWS, row: typeof SEAT_ROWS[number]): number {
  let depth = 0
  let parent = row.parent
  while (parent !== undefined && depth < 2) {
    depth += 1
    parent = rows.find(item => item.key === parent)?.parent
  }
  return depth
}

/**
 * Whether a row is drawn: every ancestor must be on. A grandchild folds with
 * the grandparent too — the accent cannot be shown by a slider that is not
 * drawn, and that slider is not drawn while the seat it belongs to is off.
 */
export function rowShown(rows: typeof SEAT_ROWS, row: typeof SEAT_ROWS[number], settings: MotionSettings): boolean {
  let parent = row.parent
  while (parent !== undefined) {
    if (!settings[parent]) return false
    parent = rows.find(item => item.key === parent)?.parent
  }
  return true
}

/**
 * The catalog's models flattened to what a row needs, and the groups they came
 * from: the list draws one section per provider, so both shapes are wanted.
 */
function rowsOf(groups: readonly ModelGroup[]) {
  const rows: { provider: string, group: string, model: ModelEntry }[] = []
  for (const group of groups) {
    // The id is the provider a selection names; the name is only what the
    // reader sees. Sending the display word makes the host reject the
    // selection with "wire field request failed boundary validation".
    const label = group.name ?? group.id
    for (const model of group.models) rows.push({ provider: group.id, group: label, model })
  }
  return rows
}

/** The catalog's groups in the order the host lists them, each with its own rows. */
function sectionsOf(groups: readonly ModelGroup[]) {
  return groups.map((group) => ({
    id: group.id,
    // A group the reader sees by its name; the id is what a selection names.
    name: group.name ?? group.id,
    models: group.models,
  }))
}

/**
 * One model's name line: the vendor's lockup in the place of its word, the
 * words around it, and the whole display name for assistive technology. A
 * model no rule claims shows its name as plain text.
 */
function ModelName(props: { name: string, brand: string | null }) {
  const parts = labelParts(props.name, props.brand)
  if (parts === null) return <span className="dsh-claude-model-name">{props.name}</span>
  return (
    <span className="dsh-claude-model-name">
      {parts.head !== '' && parts.head}
      <span className="dsh-claude-model-combine" aria-hidden="true" dangerouslySetInnerHTML={{ __html: parts.svg }} />
      {parts.tail !== '' && parts.tail}
      <span className="dsh-claude-model-combine-alt">{props.name}</span>
    </span>
  )
}

/** Whether this row is the one in use. */
function isCurrent(current: ModelCatalogSnapshot['current'], row: { provider: string, model: ModelEntry }) {
  if (current === null) return false
  if (current.model === row.model.id) return true
  // The host names the selection with its provider attached ('cn:deepseek-…')
  // while the catalog lists the bare id, or the other way round. A strict
  // comparison then matches nothing: the trigger falls back to the raw id, the
  // current model resolves to no row, and the level goes with it.
  return current.model === row.provider + ':' + row.model.id
    || row.model.id === current.provider + ':' + current.model
}

/**
 * The seat: a trigger that names the model in use, and a panel over it.
 *
 * @param props - the kit `inject` built for the session.
 */
export function ModelSeat(props: SeatKit) {
  const { directory, available } = props
  const snapshot = useSnapshot(directory.store)
  const [open, setOpen] = React.useState<'models' | 'settings' | 'effort' | null>(null)
  const [pending, setPending] = React.useState<string | null>(null)
  /** What the host said when a selection was refused, for the list to show. */
  const [failure, setFailure] = React.useState<string | null>(null)
  const host = React.useRef<HTMLDivElement | null>(null)

  // A press outside the panel, or Escape, closes it: the panel floats over the
  // transcript and must not hold the page's attention once it is read.
  React.useEffect(() => {
    if (open === null) return
    const onPress = (event: PointerEvent) => {
      if (host.current !== null && event.target instanceof Node && host.current.contains(event.target)) return
      setOpen(null)
    }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(null) }
    document.addEventListener('pointerdown', onPress, true)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onPress, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const rows = rowsOf(snapshot.groups ?? [])
  const sections = sectionsOf(snapshot.groups ?? [])
  const current = snapshot.current
  const currentRow = rows.find(row => isCurrent(current, row))
  const label = currentRow?.model.name ?? (current === null ? '选择模型' : current.model)
  // One reading feeds both the trigger's word and the card's slider: the level
  // is a property of the model in use, so it comes down with it.
  const reading = useEffortReading(currentRow?.model ?? null, snapshot.current?.reasoningEffort)
  const [settings, setSettings] = React.useState<MotionSettings>(() => props.settings.read())
  React.useEffect(() => props.settings.subscribe(setSettings), [props.settings])

  /**
   * Apply one row's model, and say so when the host refuses.
   *
   * The host answers a selection two ways: it may throw synchronously (a session
   * with no scope, an addressed subagent) or resolve to `{ ok: false, error }`.
   * Neither used to reach the reader — the row simply did nothing — so both are
   * caught here and shown under the list.
   *
   * @param row - the catalog row the press landed on.
   */
  const choose = (row: { provider: string, model: ModelEntry }) => {
    if (isCurrent(current, row)) { setOpen(null); return }
    // The press is the decision: the menu closes at once, the way the host
    // own model menu does, and the swap in the trigger shows the change
    // arriving. A refusal reopens nothing; it is reported in the list the
    // reader sees again on the next open.
    setOpen(null)
    setPending(row.model.id)
    setFailure(null)
    Promise.resolve()
      .then(() => props.select({ provider: row.provider, model: row.model.id }))
      .then((result) => {
        const answer = result as { ok?: boolean, error?: { code?: string, message?: string } } | undefined
        if (answer !== undefined && answer !== null && answer.ok === false) {
          setFailure((answer.error?.code ?? 'error') + ': ' + (answer.error?.message ?? ''))
        }
      })
      .catch((error: unknown) => setFailure(error instanceof Error ? error.message : String(error)))
      .finally(() => setPending(null))
  }

  /**
   * Commit one reasoning level for the model in use. A level named `undefined`
   * is the model's own default, which the host reads as "no reasoningEffort".
   */
  const chooseEffort = (levelId: string | undefined) => {
    // The host builds every selection from the catalog row (its own selectionOf:
    // provider = group.id, model = model.id), never from current, whose model can
    // carry a provider prefix the wire rejects with boundary validation. With no
    // row to name there is nothing to send.
    if (currentRow === undefined) {
      setFailure("当前模型不在目录里，无法调整推理等级")
      return
    }
    setFailure(null)
    Promise.resolve()
      .then(() => props.select({
        provider: currentRow.provider,
        model: currentRow.model.id,
        ...levelId === undefined ? {} : { reasoningEffort: levelId },
      }))
      .then((result) => {
        const answer = result as { ok?: boolean, error?: { code?: string, message?: string } } | undefined
        if (answer !== undefined && answer !== null && answer.ok === false) {
          setFailure((answer.error?.code ?? 'error') + ': ' + (answer.error?.message ?? ''))
        }
      })
      .catch((error: unknown) => setFailure(error instanceof Error ? error.message : String(error)))
  }

  const toggle = (key: keyof MotionSettings) => {
    const next = { ...settings, [key]: !settings[key] }
    setSettings(next)
    props.settings.write({ [key]: next[key] })
  }

  return (
    <div className="dsh-smooth-chat-seat" ref={host}>
      <button
        type="button"
        className="dsh-smooth-chat-seat-trigger"
        aria-haspopup="dialog"
        aria-expanded={open === 'models' || open === 'settings'}
        disabled={!available}
        title={available ? '模型与动效设置' : '子代理会话不能选择模型'}
        onClick={() => setOpen(open === 'models' ? null : 'models')}
      >
        <SwappingLabel text={props.resolveText(label)} />
      </button>
      {/* The level is a decision of its own with its own cadence: it gets its
          own hit area beside the model and its own card (./effort.tsx). */}
      {settings.effortSlider && <EffortTrigger
        reading={reading}
        accent={settings.effortAccent}
        open={open === 'effort'}
        press={() => setOpen(open === 'effort' ? null : 'effort')}
      />}
      {settings.effortSlider && open === 'effort' && (
        // Upstream's own card: one slider and nothing else. The marks are the
        // ones it reads — the class for the sheet's card language, data-open
        // for the field's playing() — and they live HERE rather than on the
        // model panel, which must not turn into a fixed-position card.
        <div className="dsh-claude-effort-popover" role="dialog" data-open="true" aria-label="推理等级">
          <EffortCard reading={reading} pick={(levelId) => chooseEffort(levelId)} />
        </div>
      )}
      {/* One card at a time: the effort card is its own surface, so the panel
          stands only for its two pages. Rendering it for the effort card too
          put the switches page beside the slider. */}
      {(open === 'models' || open === 'settings') && (
        <div className="dsh-smooth-chat-panel" role="dialog" aria-label="模型与动效设置">
          <div className="dsh-smooth-chat-panel-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={open === 'models'} onClick={() => setOpen('models')}>模型</button>
            <button type="button" role="tab" aria-selected={open === 'settings'} onClick={() => setOpen('settings')}>动效</button>
          </div>
          {open === 'models' ? (
            <div className="dsh-smooth-chat-panel-body dsh-claude-popover-body" role="listbox">
              {rows.length === 0 && <p className="dsh-smooth-chat-panel-empty">目录还在加载，或这个会话没有可用模型。</p>}
              {sections.map((section) => (
                <div className="dsh-claude-model-group-section" key={section.id}>
                  {/* The provider name rides the rule itself rather than trailing
                      each model: one quiet line above the group says who serves
                      it, and the model names stay clean. */}
                  <div className="dsh-claude-model-rule">
                    <span className="dsh-claude-model-rule-name">{props.resolveText(section.name)}</span>
                  </div>
                  <div className="dsh-claude-model-group-models">
                    {section.models.map((model) => {
                      const row = { provider: section.id, group: section.name, model }
                      const selected = isCurrent(current, row)
                      const brand = modelBrand(model.id, model.name)
                      return (
                        <button
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          aria-label={props.resolveText(model.name || model.id)}
                          data-brand={brand ?? undefined}
                          className="dsh-claude-popover-item dsh-claude-model-option"
                          key={section.id + '\u0000' + model.id}
                          onClick={() => choose(row)}
                        >
                          <span className="dsh-claude-model-copy">
                            <span className="dsh-claude-model-line">
                              <ModelName name={props.resolveText(model.name || model.id)} brand={brand} />
                              {pending === model.id && <span className="dsh-smooth-chat-model-pending">…</span>}
                            </span>
                          </span>
                          <span className="dsh-claude-popover-check" aria-hidden="true" />
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
              {snapshot.error != null && <p className="dsh-smooth-chat-panel-error">{snapshot.error.code}: {snapshot.error.message}</p>}
              {failure !== null && <p className="dsh-smooth-chat-panel-error">{failure}</p>}
            </div>
          ) : (
            <div className="dsh-smooth-chat-panel-body">
              {SEAT_ROWS.map(item => (!rowShown(SEAT_ROWS, item, settings) ? null : (
                <label className="dsh-smooth-chat-switch" data-switch={item.key} data-depth={depthOf(SEAT_ROWS, item)} key={item.key}>
                  <span className="dsh-smooth-chat-switch-text">
                    <span className="dsh-smooth-chat-switch-label">{item.label}</span>
                    {item.hint !== undefined && <span className="dsh-smooth-chat-switch-hint">{item.hint}</span>}
                  </span>
                  <input
                    type="checkbox"
                    checked={settings[item.key]}
                    onChange={() => toggle(item.key)}
                  />
                </label>
              )))}
              {SWITCHES.map(item => (
                <label className="dsh-smooth-chat-switch" data-switch={item.key} data-depth={0} key={item.key}>
                  <span className="dsh-smooth-chat-switch-text">
                    <span className="dsh-smooth-chat-switch-label">{item.label}</span>
                    <span className="dsh-smooth-chat-switch-hint">{item.hint}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={settings[item.key]}
                    onChange={() => toggle(item.key)}
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * The seat's words, swapped in place when the model changes.
 *
 * The theme package writes its trigger's label through shared/swapping-text:
 * the copy leaving travels up, the arriving one comes up from below after a
 * gap, and the box carries its own width across the longer of the two so the
 * level beside it does not jump. The helper owns a sizer, a frame and a size
 * subscription of its own, so a label going off the page releases it.
 *
 * @param props.text - the words to stand.
 */
function SwappingLabel(props: { text: string }) {
  const ref = React.useRef<HTMLSpanElement | null>(null)
  React.useEffect(() => {
    if (ref.current === null) return
    setSwappingText(ref.current, props.text)
  }, [props.text])
  React.useEffect(() => () => { if (ref.current !== null) releaseSwappingText(ref.current) }, [])
  return <span className="dsh-smooth-chat-seat-label" ref={ref} />
}

/** Subscribe to a snapshot source: the host's own stores follow this shape. */
function useSnapshot(store: ModelDirectory['store']) {
  const [value, setValue] = React.useState<ModelCatalogSnapshot>(() => store.getSnapshot())
  React.useEffect(() => {
    // The store answers the current value on subscribe in the host's own
    // implementation; reading it here too keeps a store that does not harmless.
    setValue(store.getSnapshot())
    return store.subscribe(() => setValue(store.getSnapshot()))
  }, [store])
  return value
}

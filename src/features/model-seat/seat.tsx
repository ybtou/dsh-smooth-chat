import * as React from 'react'
import type { ModelCatalogSnapshot, ModelDirectory, ModelEntry, ModelGroup, ModelSelectResult, ModelSelection } from '../../contracts/slots'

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
}

export const DEFAULT_MOTION: MotionSettings = {
  reveal: true,
  sendFlight: true,
  fold: true,
  follow: true,
  caret: true,
  rowSkip: true,
  reasoningAutoOpen: false,
}

/** The switches in the order the panel lists them. */
const SWITCHES: { key: keyof MotionSettings, label: string, hint: string }[] = [
  { key: 'reveal', label: '新文字淡入', hint: '流式输出的字符逐个淡入' },
  { key: 'sendFlight', label: '消息飞出', hint: '发送后气泡从输入框飞到对话区' },
  { key: 'fold', label: '展开折叠动画', hint: '工具调用、上下文注入、思考行展开收起时滚动并淡入' },
  { key: 'follow', label: '流式平滑滚动', hint: '内容变长时列平滑滑到位，而不是一帧跳' },
  { key: 'caret', label: '光标滑动', hint: '输入框的光标跟随移动' },
  { key: 'rowSkip', label: '长会话优化', hint: '屏外的行跳过排版' },
  { key: 'reasoningAutoOpen', label: '思考自动展开', hint: '模型思考时自动打开思考行；关掉则保持折叠' },
]

/** The catalog's models flattened to what a row needs. */
function rowsOf(groups: readonly ModelGroup[]) {
  const rows: { provider: string, group: string, model: ModelEntry }[] = []
  for (const group of groups) {
    for (const model of group.models) rows.push({ provider: group.provider, group: group.label ?? group.provider, model })
  }
  return rows
}

/** Whether this row is the one in use. */
function isCurrent(current: ModelCatalogSnapshot['current'], row: { provider: string, model: ModelEntry }) {
  return current !== null && current.provider === row.provider && current.model === row.model.id
}

/**
 * The seat: a trigger that names the model in use, and a panel over it.
 *
 * @param props - the kit `inject` built for the session.
 */
export function ModelSeat(props: SeatKit) {
  const { directory, available } = props
  const snapshot = useSnapshot(directory.store)
  const [open, setOpen] = React.useState<'models' | 'settings' | null>(null)
  const [pending, setPending] = React.useState<string | null>(null)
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
  const current = snapshot.current
  const currentRow = rows.find(row => isCurrent(current, row))
  const label = currentRow?.model.name ?? (current === null ? '选择模型' : current.model)
  const [settings, setSettings] = React.useState<MotionSettings>(() => props.settings.read())

  const choose = (row: { provider: string, model: ModelEntry }) => {
    if (isCurrent(current, row)) { setOpen(null); return }
    setPending(row.model.id)
    props.select({ provider: row.provider, model: row.model.id }).finally(() => setPending(null))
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
        aria-expanded={open !== null}
        disabled={!available}
        title={available ? '模型与动效设置' : '子代理会话不能选择模型'}
        onClick={() => setOpen(open === null ? 'models' : null)}
      >
        <span className="dsh-smooth-chat-seat-label">{props.resolveText(label)}</span>
      </button>
      {open !== null && (
        <div className="dsh-smooth-chat-panel" role="dialog" aria-label="模型与动效设置">
          <div className="dsh-smooth-chat-panel-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={open === 'models'} onClick={() => setOpen('models')}>模型</button>
            <button type="button" role="tab" aria-selected={open === 'settings'} onClick={() => setOpen('settings')}>动效</button>
          </div>
          {open === 'models' ? (
            <div className="dsh-smooth-chat-panel-body" role="listbox">
              {rows.length === 0 && <p className="dsh-smooth-chat-panel-empty">目录还在加载，或这个会话没有可用模型。</p>}
              {rows.map((row) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={isCurrent(current, row)}
                  className="dsh-smooth-chat-model"
                  key={row.provider + '\u0000' + row.model.id}
                  onClick={() => choose(row)}
                >
                  <span className="dsh-smooth-chat-model-name">{props.resolveText(row.model.name)}</span>
                  <span className="dsh-smooth-chat-model-group">{props.resolveText(row.group)}</span>
                  {pending === row.model.id && <span className="dsh-smooth-chat-model-pending">…</span>}
                </button>
              ))}
              {snapshot.error != null && <p className="dsh-smooth-chat-panel-error">{snapshot.error.code}: {snapshot.error.message}</p>}
            </div>
          ) : (
            <div className="dsh-smooth-chat-panel-body">
              {SWITCHES.map(item => (
                <label className="dsh-smooth-chat-switch" key={item.key}>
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

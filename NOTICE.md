# NOTICE

本插件的会话区特性移植自 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style)（MIT License），版本 0.22.6 至 master `e44138f`：

- `packages/client/src/features/chat-reveal/` → `src/features/chat-reveal/`
- `packages/client/src/features/chat-fold/` → `src/features/chat-fold/`
- `packages/client/src/features/chat-follow/` → `src/features/chat-follow/`
- `packages/client/src/features/caret/` → `src/features/caret/`
- `packages/client/src/features/chat-send/` → `src/features/chat-send/`
- `packages/client/src/features/row-skip/` → `src/features/row-skip/`
- `packages/engine/src/`（frame、bus、size-bus、scroll-ease、scroll-owner、chat-dom、host-seats、stylesheet、skin）→ `src/engine/`
The model picker, the reasoning-level slider and their vendor lockups were ported
from the same package and have since been removed: the host's own picker stands
in that seat again, so nothing of `packages/client/src/features/model/`,
`shared/popover.css` or `packages/assets/src/icons/combine/*.svg` remains in this
repository, and the lobe-icons attribution that went with it is no longer owed.

上游自身注明：对话区的增强动效改自 [alm-allen/dsh-chat-ux](https://github.com/alm-allen/dsh-chat-ux)（MIT）；reasoning-stream 改自 transitions.dev 的 "Reasoning stream"（MIT）。

移植时的改动：

- 去掉了偏好系统与设置页；动画答案恒为「总是」，思考显示恒为「逐字跟随」。
- 去掉了 message-fold、process-summary、chat-anchor、turn-nav 等非本插件范围的特性，以及整个 scheduler 层（本插件没有需要调度 pass 的特性）。
- chat-send 只留了「飞行」这一个入口：上游的「原地生长」（`send-grow.ts`）没有移植，`startMorph` 的 `capped` 与 `chatSendTextWindows` 的 `held` 参数（依赖消息折叠）一并去掉。
- 元素级标记保留 `data-dsh-claude-*` 拼写（折叠、淡入、跟随通过它们协商），页面印章与样式表标签是本插件自己的 `data-dsh-smooth-chat` / `dsh-smooth-chat`，与主题包同页时两套规则互不干扰。

节奏（pacing）移植自 [timho1047/dsh-stream-focus](https://github.com/timho1047/dsh-stream-focus)（MIT License，Copyright (c) 2026 Tim HO）：

- `packages/dsh-stream-focus/src/client/pacing.ts` 的 `nextRevealLength` → `src/features/chat-tempo/pace.ts` 的 `nextRevealLength`（同一公式：步长与余量成正比、100ms 追平、帧时长 32ms 封顶）
- `packages/dsh-stream-focus/src/client/paced-body.tsx` 的每帧循环形状（60Hz 上限、3 帧慢于 34ms 后降级、只追加才平滑）→ `src/features/chat-tempo/chat-tempo.ts`

- `packages/dsh-stream-focus/src/client/highlight-fade.ts` 的 `SKIP` 列表 → `src/features/chat-reveal/reveal-params.ts` 的 `CHAT_REVEAL_SKIP_SELECTOR`

移植时的改动：上游只对思考正文（`conversation.chat.reasoning.body`）做真节奏，助手正文因为「没有 content Factory」改用底边遮罩 + 外滚钉底（其 `normal-smoothing.ts` 注释原话）。本插件已经用 `entry.component` 接管了助手行，所以助手正文也能做真节奏——这是上游缺的那一个把手。

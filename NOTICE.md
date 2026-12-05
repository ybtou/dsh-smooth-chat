# NOTICE

本插件的会话区特性移植自 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style)（MIT License），版本 0.22.6 至 master `e44138f`：

- `packages/client/src/features/chat-reveal/` → `src/features/chat-reveal/`
- `packages/client/src/features/chat-fold/` → `src/features/chat-fold/`
- `packages/client/src/features/chat-follow/` → `src/features/chat-follow/`
- `packages/client/src/features/caret/` → `src/features/caret/`
- `packages/client/src/features/chat-send/` → `src/features/chat-send/`
- `packages/client/src/features/row-skip/` → `src/features/row-skip/`
- `packages/engine/src/`（frame、bus、size-bus、scroll-ease、scroll-owner、chat-dom、host-seats、stylesheet、skin）→ `src/engine/`
- `packages/client/src/features/model/`（brand、rows 的行结构、model-picker.css 的列表规则）与 `shared/popover.css` 的行外壳 → `src/features/model-seat/`
- `packages/assets/src/icons/combine/*.svg`（43 个厂商标识）与 `packages/client/data/model-descriptions.json` 的 `brands` 块 → `src/features/model-seat/brand-data.generated.ts`

厂商标识本身来自上游的 `scripts/data/fetch-lobe-combines.py` 从 [lobe-icons](https://github.com/lobehub/lobe-icons) 取回的 combine 图标，版权归各自厂商所有；本插件按上游同样的方式原样内嵌，仅用于在模型列表里标识厂商。

上游自身注明：对话区的增强动效改自 [alm-allen/dsh-chat-ux](https://github.com/alm-allen/dsh-chat-ux)（MIT）；reasoning-stream 改自 transitions.dev 的 "Reasoning stream"（MIT）。

移植时的改动：

- 去掉了偏好系统与设置页；动画答案恒为「总是」，思考显示恒为「逐字跟随」。
- 去掉了 message-fold、process-summary、chat-anchor、turn-nav 等非本插件范围的特性，以及整个 scheduler 层（本插件没有需要调度 pass 的特性）。
- chat-send 只留了「飞行」这一个入口：上游的「原地生长」（`send-grow.ts`）没有移植，`startMorph` 的 `capped` 与 `chatSendTextWindows` 的 `held` 参数（依赖消息折叠）一并去掉。
- 元素级标记保留 `data-dsh-claude-*` 拼写（折叠、淡入、跟随通过它们协商），页面印章与样式表标签是本插件自己的 `data-dsh-smooth-chat` / `dsh-smooth-chat`，与主题包同页时两套规则互不干扰。

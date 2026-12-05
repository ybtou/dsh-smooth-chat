# 开发日志

每个版本一条记录：这一版改了什么、修了哪个问题、怎么验证的。最新在最前。

## 0.1.0 — 2026-12-05

### 首次发布：从 dsh-claude-style 移植会话区动效，设置项写死

把主题包 0.22.6 → master `e44138f` 的六个会话区特性独立成插件，按用户要求把两项设置写死：

- **动画效果始终为「总是」**（`src/core/motion.ts`：`motionReduced()` 恒 false）。上游每个引擎的"reduced"闸门原样保留，只是答案变成常量；CSS 里所有 `[data-dsh-claude-motion="reduced"]` 规则删掉，因为本插件永远不写这个属性。
- **思考内容始终为「逐字跟随」**（`reasoning-fold.ts` 不再读 `reasoningDisplay`，运行中的行一律自动展开；`reasoning-stream.ts` 不再判断 stepped）。

移植时去掉的：偏好系统、设置页、本地化、message-fold、process-summary、chat-anchor、turn-nav、send、整个 scheduler 层（本插件的特性全是自驱动观察者，没有一个向 `ui` 注册 sync/measure/reposition 钩子）。光标引擎里 `mode()/off` 整条链路删除，而不只是把常量改成 `'typing'`——留着就是一段永远走不到的分支。

与主题包同页时的让位规则在 `core/install.ts`：有 `dsh-chat-ux` 整体让位；有 `dsh-claude-style` 只留 `rowSkip`（两边写同一批行，主题包的折叠与跟随会与本插件的叠在一起）。

### 流式输出结束后的收缩

兄弟仓库 `dsh-chat-smooth` 的 stream-slide 已经按距离定速、linear 曲线、收缩也接管、流结束后 2500ms 内继续接管；这些原样移植。它的 `chat-follow.css` 里那条 `overflow-anchor: auto` 也一并移植：宿主对 `[data-conversation-scroll]:has([data-chat-following-tail])` 写了 `overflow-anchor: none`（0.2.2-rc.5 的 `dsh-client-ui-chat/lib/client.js` 里核对过），回答收尾时块一收缩，浏览器不再保持可见内容，整列一帧上跳。

### 量过但没改

- **ResizeObserver 回调里读 `getBoundingClientRect()` 不是 paint 时的位置**。验证时在列的 resize 回调里读到"slide 刚启动、box 仍偏 33px"，一度以为是首帧跳变；单独实验（`.debug/live/` 里的 experiment）证明动画第一关键帧在创建的那一帧就生效，回调里的读数是 layout 缓存未刷新。最终用截图比对（`shot-before.png` / `shot-after.png`）确认：删掉一行后用户气泡与前 5 行纹丝不动。没有为此改代码。
- **`afterHost` 的 ResizeObserver 依赖创建顺序**。宿主重新挂载 column 时会新建它的 observer，而本插件的 observer 是在`sync()` 时按 column 建的；真机上会话切换会走 `sync()` 重建，夹具里没复现过顺序问题，没动。

### 规模与验证

- 源文件 109 个（`.ts` + `.css`），8667 行；`lib/client.js` 193043 bytes（兄弟仓库同源移植 0.5.5 是 268824）。
- `npm run typecheck` 通过；`npm run build` 通过；`npm test` 6/6；`npm run test:dom` 18/18（reveal 索引续接 12 例 + fold 开滚时机 6 例，无头 Edge）。
- 零引用导出复查：删了 8 处（`engine/colour.ts`、`engine/notify.ts` 整文件，`engine/dom.ts` 的 `buildElement/createStamp`，`chat-dom.ts` 的 `CHAT_READER_ROW_SELECTOR`，`page-zoom.ts` 的 `pageViewport`，`contracts/dom.ts` 的 `CHAT_GROUP_PART_REASONING/STEERING_ROW_KIND`，`core/feature.ts` 的 `PeerPresent`），复查 0。
- **真 Chromium 加载完整 bundle 的夹具**（`.debug/live/`，宿主 0.2.2-rc.5 的 DOM 形状与关键 CSS）：
  - 安装：body 印章、版本号、两张样式表、8 条 `::highlight` 规则。
  - 思考行：运行中自动展开；14 行思考流 105 帧用户行位移 0；窗口到顶后 `capped`，正文 `translateY(-240px)`。
  - 流式回答：文字 + 16 行表格 + 结尾 + 结束收缩，868 帧里用户行位移 0；唯一的 ±33 是夹具主动删行触发的收缩，下一帧滑行接管归位；截图确认前 5 行不动。
  - 折叠：自动展开 24 → 28.9 → 48 → 90 → … → 312（约 15 帧 ease-out），opacity 0 → 1 同步；读者收起 312 → 309 → 304 → … → 24（14 帧），opacity 1 → 0；读者展开 24 → 24.7 → 31.5 → … → 359。
  - 光标：按下原生光标（`caret-color: rgba(0,0,0,0)`），画出的光标 x 随输入 9 → 18 → 22 → 26 → 35 → …，`transition: transform 0.08s`。
  - 长会话：答案行 `laid-out` 且 `content-visibility: auto`。
  - 卸载：印章、样式表、光标、思考窗口、highlight 全部清零。
- 没在真机的 DSH 实例上装过（profile 里用户另有安排），夹具用的是宿主 bundle 里核对过的 DOM 契约。

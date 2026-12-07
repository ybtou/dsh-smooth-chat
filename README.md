# dsh-smooth-chat

为 DeepSeek Harness（dsh）Web GUI 带来顺滑的对话动效：流式文字淡入、流式平滑滚动、工具调用 / 上下文注入 / 思考行展开折叠的淡入淡出与平滑滚动、输入框光标跟随滑动、思考内容逐字跟随，以及长会话的排版优化。

从 [dsh-claude-style](https://github.com/nwflower/dsh-claude-style) 的会话区特性移植而来（MIT），去掉了设置页：**动画效果始终为「总是」，思考内容始终为「逐字跟随」**。

## 适配范围

- dsh `>=0.2.2-rc.5 <0.3.1`（在 0.2.2-rc.5 的宿主 DOM 上逐项核对过契约）
- 需要 Chromium 内核（依赖 `::highlight()`、`@starting-style`、`content-visibility`）

## 特性

| 特性 | 做什么 |
| --- | --- |
| 文字淡入 | 流式输出的新字符以 8 档透明度淡入，按到达顺序错峰；同步重绘只画本批新字符；长回答的索引按批续接而不重走整条消息 |
| 流式平滑滚动 | 宿主钉底写入的瞬间把列放回原位，再按到达节奏匀速滑到位；表格一行一行落地、回答结束后的收缩都由滑行接管，不出现单帧大位移；滚动的锚定重新打开，收起的块不再让整列一帧跳动 |
| 折叠动画 | 思考行、工具调用、上下文注入、进程组：展开时等 body 成型再从 0 滚开、同步淡入；收起时拦截点击、滚到 0 再回放；被宿主上限顶住的正文不接管，避免留空 |
| 思考逐字跟随 | 思考行默认折叠；你点开运行中的思考行时，正文在固定高度的窗口里逐步上移，到顶后带遮罩 |
| 光标滑动 | 压下原生光标，画一根跟随的光标，每次移动带 80ms 过渡 |
| 长会话优化 | 离屏行按真实高度跳过排版（`content-visibility: auto`），切回会话时用缓存高度从第一帧就跳过；进程组里新到的行与子工具行淡入，卸载的行淡出 |
| 消息飞出 | 你发出去的消息从输入框卡片变形、飞到你那一行落位：卡片外壳、工具栏、草稿文字沿途收起，落到气泡的形状；落地后与真实气泡交叉淡入 |

## 安装

```bash
dsh plugin --profile web add dsh-smooth-chat            # npm 包
dsh plugin --profile web add <owner>/dsh-smooth-chat    # GitHub
```

安装后重启 DeepSeek Harness。

## 与其他插件共存

- 页面上有 `dsh-chat-ux` 时整个插件让位（它的交互与本插件同源，会叠加）。
- 页面上有 `dsh-claude-style` 时只保留长会话排版优化，其余让位。

## 模型位与动效开关

输入框旁的模型按钮由上插件接管：点它可以看到这台机器上所有可用模型（按提供方分组，当前用着的一个标出来），选一个就会交给宿主切换；同一块面板的第二页是动效开关 —— 新文字淡入、消息飞出、展开折叠动画、流式平滑滚动、光标滑动、长会话优化、思考自动展开。拨一下立即生效，不需要刷新。

开关存在本机（`localStorage` 里 `dsh-smooth-chat:motion`）。

> 上游把设置做成宿主设置页里的一个标签页，那是主题包重绘宿主 UI 之后才有的位置；宿主的设置页不开放第三方标签页，所以这里的开关跟着模型位走。

## 卡顿采样与开关

在 Web GUI 的地址后加上 `#smooth-chat-profile` 刷新页面，右下角会出现一个面板，显示最近 10 秒的帧间隔（p50/p95/p99/max）、超过 50ms/100ms 的帧数、长任务、reveal 重绘次数与耗时、以及每个变更订阅的回调耗时。输出一段回答，把面板内容发给我即可定位。

要排除某个特性做对照，在地址后加 `#smooth-chat-off=chatFollow,chatReveal`（可填 `chatFollow` / `chatFold` / `chatReveal` / `chatRise` / `caret` / `rowSkip`）。面板第二行会写明当前生效的特性。

## 构建

```bash
npm install
npm run typecheck   # tsc --noEmit + test 的类型检查
npm run build       # lib/client.js 与 lib/host/index.js
npm test            # 单元测试（node --test）
npm run test:dom    # 真 Chromium 用例（需要 Edge 或 Chrome，EDGE_PATH 可指定）
```

`lib/` 是构建产物，不入库。

## 许可

MIT（见 [LICENSE](LICENSE)）。移植来源见 [NOTICE.md](NOTICE.md)。

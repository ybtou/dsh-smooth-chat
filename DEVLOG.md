# 开发日志

每个版本一条记录：这一版改了什么、修了哪个问题、怎么验证的。最新在最前。

## 0.2.0 — 2026-12-05

### 子工具行消失时没有淡出

真机（0.2.3-alpha.3，Tauri）：工具卡片里的子调用行由上一级自动显隐，出现有淡入，消失是瞬间没的。

读了 npm 上的 `@deepseek-ai/dsh-client-ui-tool@0.2.3-alpha.3`：子调用列表是**条件渲染**的——`subCallRows = block.subCalls.length > 0 ? <SubCallList/> : null`，列表消失就是 React 卸载。观察者看到 `removedNodes` 时节点已经脱离文档，没有东西可以淡出。上游与兄弟仓库都只做过到达淡入，没有做过卸载退场（`chat-rise` 只处理 `addedNodes`），所以这是新写的一条路。

改动（`chat-rise.ts`）：

- **退场**：`removedNodes` 里的一行被放回它原来的位置（`record.nextSibling`，next 也走了就用 `previousSibling`），标上 quiet 与 `data-dsh-claude-exit`，在同一个 240ms 里淡出并把高度、内外边距收到 0，结束或被取消时移除。高度一起收，底下的行才不会在它消失的那一帧跳上去。
- **判据换成版本无关的**：0.2.3-alpha.3 里 `classifyTool(toolName) === 'code'` 的 program call 把子调用行放在 `clsx(nested, rows)` 的 div 里，**没有 `data-subcalls` 标记**，原来的 `[data-subcalls] [data-chat-call-id]` 会漏掉它们。改为「一个 `[data-chat-call-id]` 行，祖先里还有另一个 `[data-chat-call-id]`」；卸载的节点祖先链已断，用 `record.target` 判。
- **不做的**：批量拆除（一批超过 4 行）不放回；所在容器正在滚动收起（`data-dsh-claude-rolling`）不放回；放回后量不到高度（它原本就在隐藏处）立刻移除；父节点自己也被卸载（会话切换）不放回。

### 验证

`test/dom/exit.html`（新页面，9 例）：卸载的子调用行放回、淡出、移除；它上面的行不动；隐藏列表里的行不放回；整个列表卸载按一块放回；批量拆除不放回；program call 的嵌套行放回；顶层 call 行不被当成子调用；容器滚动收起时不放回；到达的行照旧淡入。

- `lib/client.js` 200375 bytes；typecheck 通过；零引用导出 0；`npm test` 6/6；`npm run test:dom` 27/27。
- 真机确认待用户反馈。

### 量过但没改

- 0.2.3-alpha.3 的 `SubCallList` 有 `SUB_CALL_LIST_LIMIT`：只列前 N 条，其余折成一行 `[data-subcalls-omitted]`（点一下翻倍）。那一行是普通 div，不带 `data-chat-call-id`，所以它的出现与消失都不淡入淡出——它是个按钮，读者点它才展开，不属于「自动显隐」。
- 退场是把节点**放回 React 管的父节点**里。React 按引用增删子节点，多一个它不认识的节点不会让 `removeChild`/`insertBefore` 出错；夹具里没有真 React，**没有在真机上验证过 React 与放回节点的共存**。若真机上看到列表错位或重复行，把 `#smooth-chat-off=chatRise` 关掉即可定位。

## 0.1.3 — 2026-12-05

### 展开时整列被下拉，顶部留出大片空白

真机截图：展开后读者自己的消息被推到屏幕下方，顶部与消息之间是几百像素的空白。

成因是 slide 承载的偏移量。slide 的做法是「宿主钉底写入把内容上推 `wrote`，同一帧把列 `translateY(+from)` 放回原位再滑回去」，而 `from = carried + wrote`——`carried` 是上一次滑行**还没还完**的距离。列因此被画在比原位低 `carried` 像素的地方，列的第一行上方就露出 `carried` 高的空白带。上限原来是 320px，而宽写入路径（`GLIDE_WIDE_CARRY_PX = 1200`、settle 640）更宽：展开一个几百像素的 body，宿主一帧写几百像素的滚动，列就被下拉几百像素，空白带就是这么大。

改动（`slide/params.ts`、`stream-slide.ts`、`slide/animation.ts`）：

- `GLIDE_MAX_CARRY_PX` 320 → **32**。一段回答的一个片段只有几个像素、一行表格约三十像素，一段之内的欠账是平滑能藏的上限；再长就是看得见的空白，随宿主的写入落地。
- 删掉宽写入与 settle 的两条专用路径（`GLIDE_WIDE_CARRY_PX`、`GLIDE_WIDE_SLIDE_MS`、`GLIDE_SETTLE_CARRY_PX`、`GLIDE_SETTLE_SLIDE_MS`）。宽于 `GLIDE_MAX_WRITE_PX` 的写入是挂载或展开，不是回答的片段：**直接站立**，并丢掉它打断的滑行。`GLIDE_SETTLE_MS`（流结束后 2500ms 内仍算回答自己的写入）保留，走同一个 32px 上限。
- `columnSlide.oncancel` 也清 inline 偏移。原来只有 `onfinish` 会清；动画被别处取消（元素被换掉、页面卸载）时 `onfinish` 不触发，inline `transform` 会永久留下——那是同一种症状的另一种来路。

### 量过

- 夹具（短转录，列顶留在视口内；表格每 60ms 一行、正文每 20ms 两字符）：`maxTranslateY` 旧上限 60px（2 帧超过 40）→ 新上限 32px（0 帧）。
- 一帧插入 376px 的块（等同展开）：`maxTranslateY` 32px，0 帧超过 40。旧代码这条走宽写入路径，上限 1200px。

### 修一个偶发失败的 DOM 用例

`test:dom` 约 20 次里有 1 次报 `a streaming body is opened on the first frame` 失败（"opened at 324ms"）。成因在断言而不在 `openWhenShaped`：它确实在第一帧的 write 阶段就开滚，用例却用挂钟时间断言 `openedAt < 40ms`，无头浏览器的 rAF 被饿死时第一帧本来就来得晚。两条按时间断言的用例改成按帧数断言（`waited <= 1` / `<= 3`），连跑 20 次全绿。

### 量过但没改

- **列上的 `transform` 会让它成为 `position: fixed` 后代的包含块**。宿主自己用 `column.querySelector(':scope > [data-slot="conversation.chat.flow"]') ?? column` 取行，说明列里除行之外还有别的子节点；固定定位的面板若在列内，滑行期间会被一起拖走。截图里那个 Git 面板的位置很可能本来如此（面板浮在右侧，空白带正好在它后面），没有证据说它被拖动了，所以没有改。若真机上看到面板在滑行时跳动，正确做法是把 transform 打在 `[data-slot="conversation.chat.flow"]` 上而不是列上。
- 32px 的空白带仍然存在，只是不再是几百像素。要彻底没有，只能让 `carried = 0`，代价是片段到达快于滑行时长时每批丢一段剩余距离——那正是 slide 要消除的顿挫。

### 规模与验证

- `lib/client.js` 195838 bytes；typecheck 通过；零引用导出 0；`npm test` 6/6；`npm run test:dom` 18/18。
- 真机确认待用户反馈：展开后顶部是否还有空白。

## 0.1.2 — 2026--12-05

### 流式输出时的停顿：代码审计后的三处改动

真机上「输出时停顿、停顿后一口气出现」依旧，夹具复现不出。按代码逐条排查，找到三处会随会话长度变贵、或把宿主的慢放大成观感变化的机制：

- **滚动锚定与宿主的钉底对打**（`chat-follow.css`）。宿主只有一条 `overflow-anchor: none`，作用域是 `[data-conversation-scroll]:has([data-chat-following-tail])`——只在跟随尾部时关掉锚定，其余时候浏览器默认就是开的。0.1.0 无条件写 `auto`，等于在流式期间强行打开锚定：锚定每帧要一次额外布局算锚点位移，而宿主同时在写 `scrollTop`、slide 也在写 transform，三方每帧互相抵消，长会话上每次布局都是全文级。改为 `:not(:has([data-streaming], [data-shimmer]))`，只在没有流式时打开。实测结束收缩的净位移从 33px 变成 0（夹具 `endShrink.netMove`），比原规则更好。
- **淡入在慢页面上变成慢动作**（`reveal-params.ts`）。原规则 `gap > 40ms` 就把每个片段的 `bornAt` 往后推 `gap - 16.7ms`，于是每帧只前进一个标称帧：50ms/帧时 240ms 的淡入要 720ms，100ms/帧时要 1.4s，文字在低透明度上停留很久，读起来就是流式停顿。`FRAME_GAP_MS` 40 → 120（只补偿真正的卡死），`SLOW_FRAME_MS` 50 → 120、`SLOW_FRAME_RUN` 4 → 6、`YIELD_MS` 3000 → 1500（宿主忙不再是关掉淡入的理由）。
- **正在写入的行被跳过排版**（`row-skip.ts`）。`schedule()` 给所有排过版的行打 `laid-out`，流式行也在内（只跳过了写高度）。一个每批都在变的子树被 `content-visibility: auto` 跳过，收益为零（它就在屏上）却要做相关性判断。改为流式行一律不打标记，`data-streaming` 出现时取消已有标记、消失时重新测量（原来只处理消失，行在拿到 `data-streaming` 之前打的标记会一直留着）。实测流式期间 30 帧里标记 0 次、`content-visibility` 0 次为 auto；结束后照常标记并跳过。

### 开关：`#smooth-chat-off=chatFollow,chatReveal`

第四个嫌疑是 slide 每批在整列上新建/销毁合成层（浏览器侧成本，夹具的 JS 计时量不出来）。`will-change: transform` 能消掉这种抖动，但会让整列变成 fixed 定位的包含块，宿主若在列内挂 fixed 元素就会错位——不敢盲改。改为让每个特性可在地址栏关掉，在出问题的那台机器上对照，面板第二行写明当前生效的特性。

### 量过但没改

- 夹具（164 行长会话 + 三路并发流式 + 300 张样式表）在改动前后都是帧间隔 p99 16.8ms、0 长任务、reveal 每批 0.1ms——三处改动的收益在夹具里量不出来，只有真机能确认。
- `overflow-anchor` 的原规则来自兄弟仓库 0.4.8 的修复（流式回答结束时整列上跳）。它的注释说锚定「被宿主在别处关掉了」，与宿主源码不符：宿主只在自己跟随尾部时关。作用域收窄后该修复仍然成立（夹具结束收缩净位移 0），但如果真机上还有别的收尾跳动，要重新看这一条。

### 规模与验证

- `lib/client.js` 198100 bytes；typecheck 通过；`npm test` 6/6；`npm run test:dom` 18/18；零引用导出 0。
- 夹具：流式 866 帧用户行位移 0；结束收缩净位移 0；流式行标记 0 次；`overflow-anchor` 流式中 none、空闲 auto；`#smooth-chat-off` 生效（`features` 只剩没关的四项）。
- 真机确认待用户反馈：面板数据，或逐个关特性的对照结果。

## 0.1.1 — 2026-12-05

### 思考行默认不展开

`reasoning-fold.ts` 的 `press` 改为一律返回 null：思考行从折叠开始，运行中不替读者打开，结束也不替他收起。逐字跟随仍在——`reasoning-stream` 给任何"运行中且已展开"的行开窗，读者自己点开时看到的就是逐步上移的正文。

随之删掉 `read()`（没有 press 就没有 read）与 `thinkRowControl`（唯一剩下的调用方是 reasoning-stream 量 header 高度，挪了过去）。

### 卡顿采样面板

真机上报告"卡顿严重、停顿后一口气输出完"，夹具（164 行长会话 + 三路并发流式 + 300 张样式表）复现不出：帧间隔 p99 16.8ms、0 长任务、reveal 每批 0.1ms。加了一个只在 URL 带 `#smooth-chat-profile` 时挂载的面板（`engine/profiler.ts`）：最近 10 秒的帧间隔分位、>50ms/>100ms 帧数、长任务、reveal 重绘次数与耗时、每个变更订阅的回调耗时。总线分发与 reveal 重绘各多一个 `profiling()` 判断，面板不挂时是一次布尔读。

### 量过但没改

- **reveal 的让路（`revealYield`）会把宿主的慢变成观感变化**：连续 4 帧超过 50ms 就让路 3 秒，期间新字符全强度直接出现——这正是"停顿后一口气出现"的形状。但它只在宿主本来就慢时触发，根因在宿主每批的 React 重渲染；先拿真机面板数据再决定是放宽阈值还是降 reveal 的帧开销。

### 规模与验证

- `lib/client.js` 196642 bytes；typecheck 通过；零引用导出 0；`npm test` 6/6。夹具带 `#smooth-chat-profile` 跑一遍确认面板渲染。
- 真机面板数据待用户采集。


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

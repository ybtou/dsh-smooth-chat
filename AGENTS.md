# 协作约定

本文件写给在这个仓库里改代码的 agent：动手前读完。与下面冲突的个人习惯，以本文件为准。

## 0. 开工顺序

改任何代码之前，按这个顺序走一遍：

1. 加载 `ponytail` skill（见第 1 节）。
2. 读要动的文件，以及它的调用方（`grep -rn "<符号名>" src test`）。别只看 diff。
3. 判断改动落在哪条路径上：每帧（`src/engine/frame.ts`、`reveal-paint.ts` 的绘制）、每批（`reveal-diff.ts` 的扫描与重建）、还是一次性（`install` / `skin` / 设置绑定）。路径不同，第 3 节的闸门不同。
4. 先写最小方案，再按第 2、3 节决定拆不拆文件。
5. 改完：`npm run typecheck` → `npm run build` → `npm test`（碰真机 DOM 的加 `npm run test:dom`）→ 按第 4 节复查无用代码 → 写 `DEVLOG.md`、加版本号 → 一个提交。
6. 实测没有缓解：停手，按第 6 节去上游找。

## 1. 动手前先加载 ponytail

ponytail 是「最省的一版代码」这套判据：先问这东西要不要存在、仓库里有没有现成的、标准库或平台有没有、能不能一行写完，最后才写最小实现。

- 本机 skill catalog 里有 `ponytail`，默认 `full`，用 `skill` 工具按名加载。
- 没有这个 skill 时，直接取 prompt：
  `https://raw.githubusercontent.com/DietrichGebert/ponytail/main/skills/ponytail/SKILL.md`
  或它的压缩版 `https://raw.githubusercontent.com/DietrichGebert/ponytail/main/AGENTS.md`。
- 不因为「以后可能要用」加抽象、加配置项、加没人调用的参数。要留的取舍写成一行 `shortcut: <限制>, <什么时候升级>`。

## 2. 模块化

默认按边界拆。拆的依据是「谁在什么频率调用、谁和谁共享一次读写」，不是文件行数：

- 一个文件混了两种频率（一次性初始化 + 每帧执行）→ 拆。
- 一段逻辑被两处以上复用，或正确性需要单独测 → 拆成独立模块，配 `test/*.test.ts`。
- 一个函数长到读者要来回跳，但只有一条调用路径、状态全在闭包里 → 同文件内用私有函数分段，不新增模块。
- 拆完只多一层转发、稳态工作量不变 → 不拆，见第 3 节。

现状里两种做法都在：`features/chat-reveal/diff/{match,text}.ts`、`engine/scheduler/{pass,routes,viewport}.ts` 是拆出来的；`reveal-diff.ts` 保持单文件，因为索引续接、匹配与整表重建在同一次扫描里共享游标，拆开就要来回传状态。

## 3. 性能闸门

模块化有成本：跨模块调用、多一层闭包、多一次状态传递、打包体积。判据只有一条——**稳态路径上的工作量下降或至少持平**。

拆之前先答三个问题：

1. 这段代码跑在热路径上吗（每帧 / 每批，还是每次安装一次）？
2. 拆开后热路径上多做还是少做什么？少一次 DOM 读写、少一次样式解析、少扫一遍节点，是收益；多一层调用、多一次分配，是成本。
3. 收益量得出来吗？`npm run test:dom`（真 Chromium）、`.debug/` 里的采样脚本、或 DEVLOG 里已有的量法。

结论只有两种：

- 收益可量或可数（每批少一半 `querySelectorAll` 这种）→ 拆。
- 只是把同一份工作换个文件做，热路径上还多一次调用 → 不拆，留在原处，并在注释里写清为什么不拆。

别用「更清晰」当唯一理由拆热路径；也别为了省一次调用把逻辑揉进热函数、让它以后改不动——省下的调用要在量级上看得见。

## 4. 无用代码：查完调用链再删

写代码时顺手清掉自己碰出来的死代码，别留给下一轮考古。删之前必须走完调用链，删错了比留着更贵。

**什么时候查**

- 每次改动：这次碰过的文件、以及被删逻辑留在原地的旧符号。
- 每批重构收尾：全量复查一次（DEVLOG 里「零引用导出复查 0」就是这一项的记录位）。

**判据只有一条**：全仓没有任何文件提起这个名字——不是在别处被再导出，也不是只在本文件内部用。

- 只有一个定义点、没有调用点 → 删。
- 只有 `export`、没有任何 `import` → 删（`tsc` 抓不到未使用的 export，这条只能靠 grep）。
- 只剩测试在引用 → 也是死代码。测试不是保鲜剂，连测试一起删。
- 只在本文件内部用 → 不是死代码，改成不导出即可。

**grep 要覆盖四类引用**，只查符号名会漏：

1. 符号：`grep -rn "\bNAME\b" src test scripts`
2. 再导出与别名：`export { NAME }`、`export * from`、`import { NAME as X }`、`as NAME`
3. 字符串形式的动态引用：事件名、`data-dsh-claude-*` 属性、CSS 类名、`querySelector` 里的选择器、`getAttribute('…')` 的字面量
4. 生成清单：`src/features/registry.generated.ts` 由 `scripts/generate.mjs` 生成，删掉特性目录后要重跑 `npm run generate`，否则清单里留着死引用

**现成的扫描**：`.debug/dead-scan.mjs` 一次列出「声明了但全仓只出现一次」的 export（该目录已 gitignore，不在仓库里，脚本丢了就按上面四类重写一个）。它只查符号，第 2、3 类引用还得人看一眼。

**删的顺序**：先删调用点 → 再删定义 → 最后删只服务于它的类型、注释与测试。一次提交只删一类（选择器契约 / 死链 / 整文件 / 类型），别混成一大坨。

**这些不删**：`package.json` 的 `exports` 与 `files` 指向的入口（`lib/host/index.js`、`lib/client.js`、`locale/*.json`）、`cordis.patch.yml` 的注入点、`src/contracts/` 里宿主会读的契约、manifest 声明的 `install`/`manifest`、以及为对齐上游而保留的导出。判不准就留着并在注释里写清谁在用。

**删完必须重跑**：`npm run typecheck`（`noUnusedLocals` / `noUnusedParameters` 已开，挡得住本文件内的残留）、`npm test`、碰选择器或属性的加 `npm run test:dom`、`npm run build` 并对比 `lib/client.js` 字节数——删对了会变小，变大说明删掉了还在被引用的东西。

## 5. 提交：实测通过才提，一次改动一个提交

- 提交前跑完 `npm run typecheck`、`npm run build`、`npm test`；碰真机 DOM 的加 `npm run test:dom`。没实测的改动不提交；确实要留档就标「待验证」，不混进修复提交。
- 小修复单独成一个提交，能单独 `git revert <sha>`。别把无关改动塞进同一个提交。
- `DEVLOG.md` 与 `package.json` 的 `version` 随该次提交带上，不单独提交。DEVLOG 按现有格式写三块：改了什么 / 量过但没改 / 规模与验证（源文件数、`lib/client.js` 字节数、跑了哪些检查、零引用导出复查几处）。
- 提交信息用中文标题与正文，前缀 `feat` / `fix` / `refactor` / `perf` / `chore` / `docs`。
- `lib/` 是构建产物，不入库。

## 6. 没有缓解就去上游找

本地改完实测没缓解，不要在本地继续猜。

1. 先查上游有没有做过。本项目的会话区特性从 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) 0.22.6 独立出来（MIT，见 `NOTICE.md`），源码在 `packages/client/src/features/<feature>/`。
2. 抓取（在 `../.upstream/` 里跑，产物落到 `.upstream/<feature>/`）：
   `node fetch-reveal.mjs` / `fetch-fold` / `fetch-follow` / `fetch-nav` / `fetch-anchor` / `fetch-extra`。
   已抓的参考在 `.debug/upstream/`。临时直取：
   `https://raw.githubusercontent.com/Nwflower/dsh-claude-style/master/packages/client/src/features/...`
3. 上游有做法 → 照它的形状改，并在 DEVLOG 里写清「照上游哪一处」。上游也没有 → 把这条结论写进 DEVLOG，再考虑自己的方案。
4. 上游源码只作参考，不贴进 `src/`：两边作用域、命名、样式标记都不同（`src/core/coexist.ts` 专门处理这件事），混进来会打架。

## 构建与验证

- 类型检查：`npm run typecheck`（`tsc --noEmit` + `tsc -p test --noEmit`）。
- 单元测试：`npm test`。
- 真 Chromium 用例：`npm run test:dom`（需要 Edge 或 Chrome，`EDGE_PATH` 可指定路径）。
- 打包：`npm run build`，产物为 `lib/client.js` 与 `lib/host/index.js`。
- 真机调试的脚本与截图放 `.debug/`，该目录已 gitignore。

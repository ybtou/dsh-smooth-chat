<div align="center">

# DSH Smooth Chat

**为 DeepSeekRuntime（dsh）Web GUI 带来顺滑对话动效的插件。**

> **文字应该像被写出来的，而不是一帧一帧砸上来的。**

[![简体中文](https://img.shields.io/badge/lang-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-red.svg)](README.md)
[![version](https://img.shields.io/github/v/tag/ybtou/dsh-smooth-chat?style=flat&label=version&color=4D6BFE)](https://github.com/ybtou/dsh-smooth-chat/releases)
[![GitHub stars](https://img.shields.io/github/stars/ybtou/dsh-smooth-chat?style=flat&label=%E2%98%85&color=08C)](https://github.com/ybtou/dsh-smooth-chat)
[![license](https://img.shields.io/badge/license-MIT-4D6BFE.svg)](LICENSE)

</div>

## 它解决什么

对话区原本每秒重画十几次，每一次都是「整块文字换一批」。这个插件把那件事重新排了一遍时间：新到的字符先淡着出现，滚动按到达节奏滑到位，展开折叠有进有出，长回答的表头不会以源码形式停在屏幕上，很长的会话也不会因为离屏内容而变慢。

没有设置页，也没有开关表：**动效恒开，思考内容恒为逐字跟随**。装好即生效。

## 适配范围

- dsh `>=0.2.2-rc.5 <0.3.1`（0.2.2-rc.5 / 0.2.3-alpha.3 / 0.2.3-alpha.4 三版逐项核对过）
- 需要 Chromium 内核：依赖 `::highlight()`、`@starting-style`、`content-visibility`
- 不做版本分支：用 DOM 形状判据区分宿主版本，一份构建服务三版

## 特性

| 特性 | 做什么 |
| --- | --- |
| 文字淡入 | 流式输出的新字符以 8 档透明度淡入，按到达顺序错峰；代码块、链接与公式不参与淡入，直接到位 |
| 正文节奏 | 模型一次吐一大段时，屏幕按自己的节奏放出来，不整块砸下；交付的空档由手上的余量盖住，不再「停一下然后跳」 |
| 流式平滑滚动 | 宿主钉底的瞬间把列放回原位，再按到达节奏滑到位；表格逐行落地、回答结束后的收缩都由滑行接管 |
| 折叠动画 | 思考行、工具调用、上下文注入、进程组：展开等 body 成型再从 0 滚开，收起滚到 0 再回放；被宿主上限顶住的正文不接管 |
| 思考逐字跟随 | 思考行默认折叠；点开运行中的思考行时，正文在固定高度的窗口里逐步上移 |
| 表格 | 流式中的表格按 streamdown 的做法封顶并跟随最新行；表头不再以源码形式停留 |
| 光标滑动 | 压下原生光标，画一根跟随的光标，每次移动带过渡 |
| 长会话优化 | 离屏行按真实高度跳过排版，切回会话时从第一帧就跳过 |
| 消息飞出 | 你发出去的消息从输入框卡片变形、飞到你那一行落位 |

## 安装

在插件页添加包名，或通过终端安装：

```bash
dsh plugin --profile web add ybtou/dsh-smooth-chat#master
```

从 GitHub 安装会在本地跑一次构建（`prepare` 脚本），需要 Node 与网络。也可以克隆后自己构建：

```bash
git clone https://github.com/ybtou/dsh-smooth-chat
cd dsh-smooth-chat && npm install && npm run build
```

然后把目录放进 profile 的 `node_modules`（或在 profile 里指到它），重启 DeepSeekRuntime。

> 与其他主题包同页时，本插件只保留长会话排版，其余动效让给主题包：同一套动效叠两遍会互相打架。

## 文档

| 文档 | 说明 |
| --- | --- |
| [更新日志](CHANGELOG.md) | 每个版本改了什么，写给使用者看 |
| [开发日志](DEVLOG.md) | 每个版本的实现细节、量过的数、放弃的方案 |
| [协作约定](AGENTS.md) | 开工顺序、模块化与性能闸门、提交规则 |
| [第三方说明](NOTICE.md) | 上游来源、移植范围与改动 |

## 许可

除特别说明，本仓库以 MIT 授权（见 [LICENSE](LICENSE)）。

移植进来的每一处都在 [NOTICE.md](NOTICE.md) 里标了来源与改动，各自的许可随之保留。

## 鸣谢

- 会话区动效移植自 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style)（MIT）。本插件从它 0.22.6 至 master `e44138f` 的会话区特性独立出来，去掉了偏好系统与设置页。
- 上游的对话区增强动效改自 [alm-allen/dsh-chat-ux](https://github.com/alm-allen/dsh-chat-ux)（MIT）；reasoning-stream 改自 transitions.dev 的 "Reasoning stream"（MIT）。这两层来源随上游一并继承。
- 引擎思路参考 [Laplace-bit/dsh-smooth-stream](https://github.com/Laplace-bit/dsh-smooth-stream)（MIT）：缓冲与每帧预算。
- 正文节奏的步长公式与「代码、链接、公式不淡入」的跳过列表移植自 [timho1047/dsh-stream-focus](https://github.com/timho1047/dsh-stream-focus)（MIT，Copyright (c) 2026 Tim HO）。
- 表格封顶的做法照 [vercel/streamdown](https://github.com/vercel/streamdown)（Apache-2.0）：只取思路与数值，没有引入依赖。
- 「钠 / Sodium」这个名字致敬 Minecraft 的 [Sodium](https://github.com/CaffeineMC/sodium) 渲染优化模组，本插件与它无关。

本插件是非官方爱好者作品，与 DeepSeek 官方没有关联。

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=ybtou/dsh-smooth-chat&type=Date)](https://star-history.com/#ybtou/dsh-smooth-chat&Date)

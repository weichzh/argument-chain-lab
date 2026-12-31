# 论证链实验室

政治立场测试先问你赞成哪种主张，再追问你的理由和适用条件。回答同一个问题的人，可能有不同的考虑。

首页有三个入口。

- **政治立场测试**根据你的选择调整后续问题。例如，选择不设常设全国政府，就会追问各地怎样处理公共事务。你可以略过问题、补充说明，在答题卡里核对具体情境、检索和修改回答。答卷按领域列出立场和依据，有足够的跨领域证据时才给出整体流派。
- **[访谈 Skill](public/skills/stance-interview/SKILL.md)** 可以从自己的例子开始，也可以接续网页导出的单题记录。解压后交给支持 Python 3.10 或更高版本的对话助手。脚本根据结构化记录安排下一问，允许暂停、修订和停止。
- **[完整方法论](src/components/MethodChapters.jsx)** 从专家政府是否需要改选讲起，讨论事实与规范、对照检验、例外、价值的可比性和反例。阅读网页时可以切换示例回答，观察下一问怎样变化。站点地址后加 `#method` 可以直接阅读。

## 保存与分享

回答、草稿和主动保存的完整报告保存在当前浏览器。分享时可选择跨领域参照或单个领域。链接和图片只展示所选范围、流派或倾向名称，以及有依据时的一条认同。图片固定为 1200 × 1500 像素。下载的答卷、单题记录和访谈文件可能包含本人原话。

本地数据面板可以单独导出当前进度和归档记录。访谈 Skill 在运行脚本的设备上保存明文记录，网页不会自动向助手传送答卷。

## 本地开发

```bash
npm ci
npx playwright install chromium
npm run dev
```

`npm run verify:formal` 使用 [lean-toolchain](lean-toolchain) 指定的 Lean 4 版本。可用 elan 管理工具链，或将环境变量 `LEAN` 指向相应版本的可执行文件。脚本检查[初答覆盖与情境关系](formal/Coverage.lean)和[参照规则](formal/References.lean)的证明，逐个议题穷举原答组合，并在有限输入下对照 Lean 模型与网页的选题、流派选择和分享规则。

`npm run test:release` 运行形式化验证、规则校验、静态站点检查和浏览器回归。`npm run build:pages` 生成 GitHub Pages 目录和压缩包，`npm run build:offline` 生成可直接打开的单文件网页。

领域用语见 [CONTEXT.md](CONTEXT.md)，部署与验收见 [docs/DEPLOY.md](docs/DEPLOY.md)。

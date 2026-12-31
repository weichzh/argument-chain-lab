# 构建与发布

使用 Node.js 24、Python 3.10 或更高版本和 Chromium 完成验收。

```bash
npm ci
npx playwright install chromium
npm run test:release
```

## 静态站点

`npm run build:pages` 生成 `dist/pages/` 和 `.tmp/argument-chain-lab-<版本>-pages.zip`。发布到 GitHub Pages 时使用该目录的内容，包含根目录的 `index.html` 和 `.nojekyll`。项目站点使用相对资源路径。构建时从 `GITHUB_REPOSITORY` 推导分享预览地址，使用自定义域名时通过 `PAGES_URL` 指定完整的 HTTPS 站点根地址。

常规静态托管使用 `dist/client/`。需要 Sites 入口时同时提供 `dist/server/`。部署包只包含测试使用的资源，个人答卷、访谈记录和本机配置不得放入发布目录。

`npm run build:offline` 在 `.tmp/` 中生成独立的 HTML 文件和访谈 Skill 压缩包。离线文件内嵌问卷、样式和 Skill，可保存报告图片。使用分享链接需要可访问的站点地址。

## 验收

`npm run test:release` 会校验题库和推测规则，检查 Pages 压缩包在项目子目录中的行为，断网核对单文件版的阅读、下载和续答，再对实际构建运行浏览器测试。独立的兼容性测试在另一站点运行，测试夹具不进入发布目录。

- 从首页分别进入测试、访谈 Skill 和完整方法论，核对手机排版、章节链接和页面刷新。切换方法论中的示例回答后，正式答卷保持原状。
- 完成初答、制度相关的追问和流派核对。检查改答后只保留适用的回答和核对依据。
- 检查完整报告能在本地保存和取回。用干净浏览器打开分享链接，核对分享范围及独立答题。检查导出图片和单题文件。
- 核对 `release.json` 的 `applicationVersion`、`modelVersion`、`sourceCommit` 和 `sourceDirty`。核验 `adaptiveEdition`，并核对问卷和评分模型文件与各自的 SHA-256 摘要一致。

正式发布从干净且已推送的提交构建。获授权完成部署后，在实际站点复核版本文件、资源路径和关键操作。区分本地验收和线上验收。

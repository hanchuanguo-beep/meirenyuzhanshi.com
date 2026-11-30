# meirenyuzhanshi.com 个人网站

## 发一篇新文章
1. 新建文件夹 `content/posts/<别名>/`（别名只用小写英文、数字、连字符，它就是网址：`/articles/<别名>.html`）。
2. 在里面放 `index.md` 和封面（如 `cover.png`）。
3. 推送到 `main`，GitHub Actions 自动构建并上线。首页卡片、左侧目录、上一篇/下一篇都会自动更新。

`index.md` 开头示例：

```
---
title: "文章完整标题"
date: 2026-12-01
description: "一句话摘要，也用于分享卡片"
tags: ["AI", "产品"]
cover: "cover.png"
draft: false
# 以下可选
stage: 成熟            # 萌芽 / 生长 / 成熟，默认成熟
short_title: "首页短标题"
nav_label: "左侧目录短名"
summary: "首页卡片摘要，默认用 description"
cover_alt: "封面图说明"
---
正文用 Markdown，`## 二级标题` 会自动进入文章目录。
```

`draft: true` 的文章不会发布。

## 本地
- 需要 Node 20 以上：`npm ci` 安装一次。
- `npm run build` 生成到 `_site/`；`npm run preview` 生成并在 http://127.0.0.1:8765 预览。

## 目录
- `content/posts/` 文章　`templates/` 首页和文章模板　`static/` 样式、动画、字体、实验页、404、CNAME（原样复制）
- `build.mjs` 生成脚本　`.github/workflows/deploy.yml` 自动发布

# 郭晗川的个人网站

AI 产品经理郭晗川的个人网站，纯静态页面，双击 `index.html` 即可本地预览。

## 目录

- `index.html`：首页（开场 → 文章 → 实验 → 关于我）
- `style.css`：全站样式（首页和文章页共用），米白纸色
- `garden.js`：「文字生长」动画引擎，开场和实验页共用
- `motion.js`：首页开场的那句话、滚动时的开场淡出和内容浮现、阅读进度条、导航高亮
- `lab/garden.html`：实验「文字生长」，访客可以自己打字
- `lab/temperature.html`：实验「温度」，拖动温度看概率分布变化（示意数据）
- `lab/context.html`：实验「健忘的窗口」，演示上下文窗口装不下时模型会忘事
- `404.html`：找不到页面时显示（GitHub Pages 自动使用）
- `CNAME`：GitHub Pages 自定义域名，内容为 meirenyuzhanshi.com
- `fonts/`：标题用的中文衬线字体（只含用到的字）。改开场那句话或栏目标题时，新出现的字需要重新生成字体子集，否则会用系统宋体代替
- `articles/`：文章页面，每篇一个 `.html`，配图放在同名文件夹中

文章生长阶段：首页每篇文章前的小图标，`#stage-1` 萌芽（想法）、`#stage-2` 生长（在改）、`#stage-3` 成熟（定稿），改 `<use href>` 即可。

改开场那句话：改 `index.html` 里 `<h1 id="title">` 的文字即可。

## 状态

2026-11-29 已从阿里云下线，准备改用 GitHub Pages 托管：把本文件夹里的全部内容（含 `CNAME`）上传到仓库根目录即可。
文章配图已压缩为 1600 像素宽的 JPG。联系邮箱：hikinll@163.com。

## 实验参考

温度实验参考了 [LLM Sampling Visualizer](https://github.com/Louis-7/llm-sampling-visualizer) 的交互思路：把温度、候选概率和抽样结果放在一起。此站为独立实现，使用示意分数，不调用模型服务。

健忘的窗口演示“丢弃最早消息”的一种历史裁剪策略，不代表所有聊天产品的实现。

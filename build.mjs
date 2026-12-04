// 生成网站：读 content/posts/<别名>/index.md，输出到 _site/
// 用法：npm run build
import fs from 'node:fs';
import path from 'node:path';
import { Marked } from 'marked';
import yaml from 'js-yaml';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, '_site');
const POSTS = path.join(ROOT, 'content/posts');
const SITE = 'https://meirenyuzhanshi.com';
const STAGES = { '萌芽': ['stage-1', '萌芽：还是想法'], '生长': ['stage-2', '生长：还在修改'], '成熟': ['stage-3', '成熟：已定稿'] };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fail = (msg) => { console.error('构建失败：' + msg); process.exit(1); };
// 没写短标题时，取标题里第一个“：”或“？”之前的部分
const autoShort = (t) => { const m = t.match(/^(.{4,}?)[：？?:]/); return m ? m[1].trim() : t; };
const fill = (tpl, map) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => map[k] ?? '');

function toDate(v, file) {
  const d = v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) fail(`${file} 的 date 不是 YYYY-MM-DD`);
  return d;
}

export function renderBody(md) {
  const toc = [];
  const marked = new Marked({ gfm: true, breaks: false });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        if (depth !== 2) return `<h${depth}>${inner}</h${depth}>\n`;
        const id = `section-${toc.length + 1}`;
        toc.push({ id, text: inner });
        return `<h2 id="${id}">${inner}</h2>\n`;
      },
    },
  });
  const html = marked.parse(md);
  return { html, toc };
}

function readPosts() {
  if (!fs.existsSync(POSTS)) return [];
  const posts = [];
  for (const slug of fs.readdirSync(POSTS).sort()) {
    const dir = path.join(POSTS, slug);
    const file = path.join(dir, 'index.md');
    if (!fs.existsSync(file)) continue;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) fail(`文件夹名 ${slug} 只能用小写英文、数字和连字符`);
    const raw = fs.readFileSync(file, 'utf8');
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!m) fail(`${slug}/index.md 开头缺少 --- 包住的文章信息`);
    let fm;
    try { fm = yaml.load(m[1]) || {}; } catch (e) { fail(`${slug}/index.md 文章信息格式错误：${e.message}`); }
    if (fm.draft === true) continue;
    if (!fm.title) fail(`${slug}/index.md 缺少 title`);
    const date = toDate(fm.date, `${slug}/index.md`);
    const stage = fm.stage || '成熟';
    if (!STAGES[stage]) fail(`${slug}/index.md 的 stage 只能是 萌芽 / 生长 / 成熟`);
    let cover = fm.cover ? String(fm.cover).replace(/^\.\//, '') : null;
    if (cover && !fs.existsSync(path.join(dir, cover))) fail(`${slug}/index.md 写了封面 ${cover}，但文件夹里没有这个文件`);
    posts.push({
      slug, dir, date, stage, cover,
      title: String(fm.title),
      description: String(fm.description || ''),
      tags: fm.tags || [],
      shortTitle: String(fm.short_title || autoShort(String(fm.title))),
      navLabel: String(fm.nav_label || fm.short_title || autoShort(String(fm.title))),
      summary: String(fm.summary || fm.description || ''),
      coverAlt: String(fm.cover_alt || ''),
      coverSize: fm.cover_size,
      cardWindow: fm.card_window || '',
      headStyle: fm.head_style || '',
      body: m[2],
    });
  }
  // 新的在前；同一天按别名排
  posts.sort((a, b) => (b.date.localeCompare(a.date)) || a.slug.localeCompare(b.slug));
  return posts;
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (e.name === '.DS_Store') continue;
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    e.isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
}

function build() {
  const posts = readPosts();
  if (!posts.length) fail('没有找到任何文章');
  fs.rmSync(OUT, { recursive: true, force: true });
  copyDir(path.join(ROOT, 'static'), OUT);
  fs.mkdirSync(path.join(OUT, 'articles'), { recursive: true });
  const articleTpl = fs.readFileSync(path.join(ROOT, 'templates/article.html'), 'utf8');
  const indexTpl = fs.readFileSync(path.join(ROOT, 'templates/index.html'), 'utf8');

  posts.forEach((p, i) => {
    // 封面和同目录其他资源（除 index.md）复制到 articles/<别名>/
    const assetDir = path.join(OUT, 'articles', p.slug);
    for (const f of fs.readdirSync(p.dir)) {
      if (f === 'index.md' || f.startsWith('.')) continue;
      fs.mkdirSync(assetDir, { recursive: true });
      fs.copyFileSync(path.join(p.dir, f), path.join(assetDir, f));
    }
    const { html, toc } = renderBody(p.body);
    const newer = posts[i - 1], older = posts[i + 1];
    let nav = '';
    if (older || newer) {
      nav = '<nav class="article-nav" aria-label="更多文章">' +
        (older ? `<a class="prev" href="${older.slug}.html"><small>← 上一篇</small><span>${esc(older.shortTitle)}</span></a>` : '') +
        (newer ? `<a class="next" href="${newer.slug}.html"><small>下一篇 →</small><span>${esc(newer.shortTitle)}</span></a>` : '') +
        '</nav>';
    }
    const size = Array.isArray(p.coverSize) ? ` width="${p.coverSize[0]}" height="${p.coverSize[1]}"` : '';
    const url = `${SITE}/articles/${p.slug}.html`;
    const out = fill(articleTpl, {
      TITLE: esc(p.title),
      DESCRIPTION: esc(p.description),
      URL: url,
      DATE: p.date,
      OG_IMAGE: p.cover ? `  <meta property="og:image" content="${SITE}/articles/${p.slug}/${p.cover}">` : '',
      HEAD_STYLE: p.headStyle ? `  <style>${p.headStyle}</style>` : '',
      COVER: p.cover ? `      <img class="article-cover" src="${p.slug}/${p.cover}" alt="${esc(p.coverAlt)}"${size} decoding="async">` : '',
      TOC: toc.length ? `      <details class="article-toc"><summary>文章目录</summary><ul>${toc.map((t) => `<li><a href="#${t.id}">${t.text}</a></li>`).join('')}</ul></details>` : '',
      BODY: html.trim(),
      NAV: nav,
    });
    fs.writeFileSync(path.join(OUT, 'articles', `${p.slug}.html`), out);
  });

  const navHtml = posts.map((p, i) => `          <li><a href="articles/${p.slug}.html" data-i="${i}">${esc(p.navLabel)}</a></li>`).join('\n');
  const cardsHtml = posts.map((p) => {
    const [sym, label] = STAGES[p.stage];
    return `        <li class="card">
          <a href="articles/${p.slug}.html">
            <div class="card-head">
              <svg class="stage" role="img" aria-label="${label}"><title>${label}</title><use href="#${sym}"/></svg>
              <h3 class="entry-title">${esc(p.shortTitle)}</h3>
              <time datetime="${p.date}">${p.date.slice(0, 7).replace('-', '.')}</time>
            </div>
            <div class="card-body">
              <p>${esc(p.summary)}</p>${p.cardWindow ? '\n              ' + String(p.cardWindow).trim() : ''}
            </div>
          </a>
        </li>`;
  }).join('\n');
  const withCover = posts.find((p) => p.cover);
  fs.writeFileSync(path.join(OUT, 'index.html'), fill(indexTpl, {
    NAV: navHtml,
    CARDS: cardsHtml,
    COUNT: String(posts.length),
    OG_IMAGE: withCover ? `${SITE}/articles/${withCover.slug}/${withCover.cover}` : '',
  }));
  // 全部文章页：按年份分组
  const years = {};
  posts.forEach((p) => (years[p.date.slice(0, 4)] ||= []).push(p));
  const list = Object.keys(years).sort().reverse().map((y) => `      <h2>${y}</h2>\n      <ul>\n` + years[y].map((p) =>
    `        <li><a href="${p.slug}.html"><time datetime="${p.date}">${p.date.slice(5).replace('-', '.')}</time><strong>${esc(p.title)}</strong><span>${esc(p.summary)}</span></a></li>`).join('\n') + '\n      </ul>').join('\n');
  fs.writeFileSync(path.join(OUT, 'articles', 'index.html'), `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="郭晗川的全部文章，共 ${posts.length} 篇。">
  <meta property="og:title" content="全部文章 · 郭晗川">
  <meta property="og:url" content="${SITE}/articles/">
  <title>全部文章 · 郭晗川</title>
  <link rel="stylesheet" href="../style.css?v=20261204l">
  <link rel="canonical" href="${SITE}/articles/">
</head>
<body>
  <header class="wrap top"><a class="brand" href="../index.html#articles">← 返回首页</a></header>
  <main class="wrap">
    <article class="article-page archive">
      <h1>全部文章</h1>
      <p class="label">共 ${posts.length} 篇</p>
${list}
    </article>
  </main>
<footer class="wrap foot"><a href="mailto:hikinll@163.com">hikinll@163.com</a><a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">湘ICP备2026055700号</a></footer>
</body>
</html>
`);
  console.log(`已生成 ${posts.length} 篇文章 → _site/`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) build();

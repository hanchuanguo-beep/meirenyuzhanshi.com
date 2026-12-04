/* 首页：开场文字生长、阅读进度条、导航高亮 */
(function () {
  'use strict';

  const canvas = document.querySelector('.hero .garden');
  if (canvas && window.TextGarden) {
    const garden = TextGarden.create(canvas, { sizeFrac: 0.2, centerY: 0.46, maxWidth: 0.78 });
    const text = document.getElementById('title').textContent.trim();
    const fontReady = document.fonts && document.fonts.load
      ? document.fonts.load('600 100px "SerifSC"', text).catch(() => {})
      : Promise.resolve();
    const timeout = new Promise(r => setTimeout(r, 1500));
    Promise.race([fontReady, timeout]).then(() => {
      garden.fontsReady();
      garden.typeOut(text, { delay: 450, interval: 230 });
    });
  }

  // 顶栏载入时轻轻浮现（第一帧后显示；1.5 秒兜底）
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.classList.add('pre-ready');
    const ready = () => document.documentElement.classList.remove('pre-ready');
    requestAnimationFrame(() => requestAnimationFrame(ready));
    setTimeout(ready, 1500);
  }

  const progress = document.querySelector('.reading-progress');
  const header = document.querySelector('.home .top');
  const links = [...header.querySelectorAll('nav a')];
  const sections = links.map(a => document.getElementById(a.hash.slice(1)));
  let pending = false;

  function update() {
    pending = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0) + ')';
    document.body.classList.toggle('scrolled', scrollY > 8);
    const line = header.getBoundingClientRect().bottom + innerHeight * 0.2;
    let active = -1;
    sections.forEach((s, i) => { if (s.getBoundingClientRect().top <= line) active = i; });
    if (max > 0 && scrollY >= max - 2) {
      const selected = links.findIndex(link => link.hash === location.hash);
      const target = sections[selected];
      // 栏目靠近页尾时，浏览器可能无法将它滚到导航下方。
      const targetClamped = target &&
        target.getBoundingClientRect().top > parseFloat(getComputedStyle(target).scrollMarginTop) + 2;
      active = targetClamped ? selected : sections.length - 1;
    }
    links.forEach((a, i) => {
      if (i === active) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  }
  // 滚动时开场慢慢退后：画布比页面滚得慢一点，并逐渐变淡
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hero = document.querySelector('.hero');
  const heroLine = hero && hero.querySelector('.hero-line');
  function heroFade() {
    if (!hero || !canvas) return;
    if (reduced.matches) { canvas.style.opacity = ''; if (heroLine) heroLine.style.opacity = ''; canvas.style.transform = ''; return; }
    const h = hero.offsetHeight;
    const p = Math.min(1, Math.max(0, scrollY / h));
    canvas.style.opacity = (1 - p * 0.9).toFixed(3);
    canvas.style.transform = 'translate3d(0,' + (p * h * 0.3).toFixed(1) + 'px,0)';
    if (heroLine) heroLine.style.opacity = Math.max(0, 1 - p * 2.2).toFixed(3);
  }

  // 栏目内容进入视野时轻轻浮现，同一栏目里依次错开
  if ('IntersectionObserver' in window && !reduced.matches) {
    const groups = [...document.querySelectorAll('.section:not(.stack-section)')].map(sec =>
      [sec.querySelector('h2'), ...sec.querySelectorAll('.lab-cards > li, .about-lead, .term')]
    );
    groups.push([document.querySelector('.foot')]);
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });
    groups.forEach(list => list.filter(Boolean).forEach((el, i) => {
      el.classList.add('reveal');
      el.style.setProperty('--d', Math.min(i, 6) * 0.07 + 's');
      io.observe(el);
    }));
    document.documentElement.classList.add('reveal-on');
    // 点导航直达某栏目时，目标栏目直接显示，不用等
    addEventListener('hashchange', () => {
      const t = document.getElementById(location.hash.slice(1));
      if (t) t.querySelectorAll('.reveal').forEach(el => el.classList.add('in'));
    });
  }


  // ---------- 文章 ----------
  // 桌面：卡片排在横放的滚筒上，页面滚过这一段时滚筒跟着转到下一篇，
  // 用临界阻尼弹簧过渡（平滑、不回弹），不拦截页面滚动。
  // 手机或“减少动态效果”：普通卡片列表，滑到时依次浮上来。
  const root = document.documentElement;
  const stackSec = document.querySelector('.stack-section');
  const stage = stackSec && stackSec.querySelector('.drum-stage');
  const drumEl = stage && stage.querySelector('.stack');
  const allCards = stackSec ? [...stackSec.querySelectorAll('.card')] : [];
  const allLinks = stackSec ? [...stackSec.querySelectorAll('.stack-nav a')] : [];
  const wide = matchMedia('(min-width: 821px)');
  const PER = 3, pages = Math.max(1, Math.ceil(allCards.length / PER));
  const pager = stackSec && stackSec.querySelector('.pager');
  const STEP = 28;
  let cards = [], stackLinks = [], maxA = 0, page = 0;
  let drumOn = false, angle = 0, vel = 0, target = 0, manualAt = null, raf = 0, last = 0;
  function showPage(n) {
    page = Math.max(0, Math.min(pages - 1, n));
    const lo = page * PER, hi = lo + PER;
    allCards.forEach((c, i) => { c.hidden = i < lo || i >= hi; });
    allLinks.forEach((a, i) => { a.parentElement.hidden = i < lo || i >= hi; });
    cards = allCards.slice(lo, hi); stackLinks = allLinks.slice(lo, hi);
    cards.forEach((c, i) => c.style.setProperty('--i', i));
    maxA = (cards.length - 1) * STEP;
    if (pager) {
      pager.hidden = pages < 2;
      // 页码：页数多时只显示首页、末页和当前页前后各一页
      pager.querySelector('.pg-prev').disabled = page === 0;
      pager.querySelector('.pg-next').disabled = page === pages - 1;
      const nums = pager.querySelector('.pg-nums');
      const show = [];
      for (let k = 0; k < pages; k++) if (pages <= 7 || k === 0 || k === pages - 1 || Math.abs(k - page) <= 1) show.push(k);
      nums.innerHTML = '';
      show.forEach((k, j) => {
        if (j && k - show[j - 1] > 1) { const g = document.createElement('span'); g.className = 'pg-gap'; g.textContent = '…'; nums.appendChild(g); }
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = String(k + 1).padStart(2, '0');
        b.setAttribute('aria-label', '第 ' + (k + 1) + ' 页');
        if (k === page) b.setAttribute('aria-current', 'page');
        b.addEventListener('click', () => flipTo(k));
        nums.appendChild(b);
      });
    }
  }
  showPage(0);
  function scrollTarget() {
    const r = stage.getBoundingClientRect();
    const c = r.top + r.height / 2;
    return Math.min(1, Math.max(0, (innerHeight * 0.85 - c) / (innerHeight * 0.7))) * maxA;
  }
  function paint() {
    drumEl.style.setProperty('--a', angle.toFixed(3) + 'deg');
    const act = Math.round(angle / STEP);
    stackLinks.forEach((a, i) => a.classList.toggle('on', i === act));
    allCards.forEach(c => c.classList.remove('front'));
    if (cards[act]) cards[act].classList.add('front');
    allLinks.forEach(a => a.classList.remove('on'));
    if (stackLinks[act]) stackLinks[act].classList.add('on');
  }
  function tick(t) {
    raf = 0;
    const dt = Math.min(64, last ? t - last : 16) / 1000; last = t;
    const w = 8.5;
    for (let rem = dt; rem > 0; rem -= 0.004) {
      const h = Math.min(rem, 0.004);
      vel += (w * w * (target - angle) - 2 * w * vel) * h;
      angle += vel * h;
    }
    if (Math.abs(target - angle) < 0.0005 && Math.abs(vel) < 0.01) { angle = target; vel = 0; last = 0; paint(); return; }
    paint();
    raf = requestAnimationFrame(tick);
  }
  function go() { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } }
  function aim(i) { target = i * STEP; manualAt = scrollY; go(); }
  function setDrum(initial) {
    const on = !!stage && wide.matches && !reduced.matches && cards.length > 0;
    drumOn = on;
    root.classList.toggle('drum-on', on);
    if (on) {
      root.classList.remove('cards-in');
      target = 0; angle = 0; vel = 0; paint();
    } else {
      if (drumEl) drumEl.style.removeProperty('--a');
      cards.forEach(c => c.classList.remove('front'));
      if (!initial) cards.forEach(c => c.classList.add('in'));
    }
  }
  setDrum(true);
  if (!drumOn && cards.length && 'IntersectionObserver' in window && !reduced.matches) {
    root.classList.add('cards-in');
    allCards.forEach((c, i) => c.style.setProperty('--d', (i % PER) * 0.12 + 's'));
    const cio = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); cio.unobserve(e.target); }
    }), { rootMargin: '0px 0px -10% 0px' });
    allCards.forEach(c => cio.observe(c));
  }
  function stackUpdate() {
    if (!stackLinks.length) return;
    if (drumOn) {
      // 滚筒不再跟随页面滚动，只由目录和点击卡片转动，页面可以直接滑过文章区
      return;
    }
    const mid = innerHeight * 0.45;
    let active = 0;
    cards.forEach((c, i) => { if (c.getBoundingClientRect().top < mid) active = i; });
    stackLinks.forEach((a, i) => a.classList.toggle('on', i === active));
  }
  allLinks.forEach((a, g) => {
    // 桌面：指到目录项，滚筒转到那篇；点击直接打开文章
    const li = () => g - page * PER;
    a.addEventListener('mouseenter', () => { if (drumOn) aim(li()); });
    a.addEventListener('focus', () => { if (drumOn) aim(li()); });
    a.addEventListener('click', e => {
      if (drumOn) return;
      e.preventDefault();
      allCards[g].scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'center' });
    });
  });
  allCards.forEach((c, g) => c.querySelector('a').addEventListener('click', e => {
    // 点到斜着的卡片，先把它转到正面；点正面的卡片才打开
    if (drumOn && !c.classList.contains('front')) { e.preventDefault(); aim(g - page * PER); }
  }));
  // 鼠标在滚筒上滑动 / 拖动：转到上一篇或下一篇；转到头再滑，页面照常滚动
  if (stage) {
    let acc = 0, lockUntil = 0, cur = () => Math.round(target / STEP);
    stage.addEventListener('wheel', e => {
      if (!drumOn || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      const dir = e.deltaY > 0 ? 1 : -1, next = cur() + dir;
      if (next < 0 || next > cards.length - 1) { acc = 0; return; }
      e.preventDefault();
      const now = performance.now();
      if (now < lockUntil) return;
      acc += e.deltaY;
      if (Math.abs(acc) >= 40) { acc = 0; lockUntil = now + 380; aim(next); }
    }, { passive: false });
    let dragY = null, moved = false;
    stage.addEventListener('pointerdown', e => { if (drumOn && e.pointerType === 'mouse') { dragY = e.clientY; moved = false; } });
    addEventListener('pointermove', e => {
      if (dragY === null) return;
      const d = dragY - e.clientY;
      if (Math.abs(d) > 50) {
        const next = Math.max(0, Math.min(cards.length - 1, cur() + (d > 0 ? 1 : -1)));
        if (next !== cur()) aim(next);
        dragY = e.clientY; moved = true;
      }
    });
    addEventListener('pointerup', () => { dragY = null; });
    stage.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    stage.addEventListener('dragstart', e => e.preventDefault());
  }
  let flipping = false;
  function flipTo(n) {
    if (flipping || n === page || n < 0 || n >= pages) return;
    const dir = n > page ? 1 : -1;
    if (reduced.matches || !drumEl) {
      showPage(n); cards.forEach(c => c.classList.add('in'));
      if (drumOn) { target = angle = vel = 0; paint(); } else stackUpdate();
      return;
    }
    if (!drumOn) {
      // 手机：卡片整体滑出再滑入
      flipping = true;
      drumEl.style.transition = 'opacity .16s, transform .16s';
      drumEl.style.opacity = '0'; drumEl.style.transform = 'translateX(' + (-dir * 24) + 'px)';
      setTimeout(() => {
        showPage(n); cards.forEach(c => c.classList.add('in'));
        drumEl.style.transition = 'none'; drumEl.style.transform = 'translateX(' + (dir * 24) + 'px)';
        requestAnimationFrame(() => requestAnimationFrame(() => {
          drumEl.style.transition = 'opacity .22s, transform .22s';
          drumEl.style.opacity = ''; drumEl.style.transform = '';
          flipping = false;
        }));
      }, 160);
      return;
    }
    // 桌面：滚筒顺着方向继续转走，新的一组从另一侧转进来
    flipping = true;
    target = dir > 0 ? (cards.length - 1) * STEP + STEP * 1.6 : -STEP * 1.6;
    go();
    setTimeout(() => {
      showPage(n);
      angle = dir > 0 ? -STEP * 1.6 : (cards.length - 1) * STEP + STEP * 1.6;
      vel = 0;
      target = dir > 0 ? 0 : (cards.length - 1) * STEP;
      paint(); go();
      flipping = false;
    }, 200);
  }
  if (pager) {
    pager.querySelector('.pg-prev').addEventListener('click', () => flipTo(page - 1));
    pager.querySelector('.pg-next').addEventListener('click', () => flipTo(page + 1));
    // 键盘左右键也能翻页（焦点在文章区时）
    stackSec.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') flipTo(page + 1);
      else if (e.key === 'ArrowLeft') flipTo(page - 1);
    });
  }
  wide.addEventListener('change', () => setDrum(false));

  // ---------- 生长带：茎的高度随滚动起伏 ----------
  const stems = document.querySelector('.stems');
  const stemEls = [];
  if (stems) {
    const base = [44, 58, 36, 66, 50, 72, 40, 62, 54, 80, 46, 68, 38, 74, 56, 84, 48, 64, 42, 70, 52, 78, 60, 86];
    base.forEach(b => { const s = document.createElement('span'); s.style.setProperty('--h', b + '%'); stems.appendChild(s); stemEls.push(s); });
  }
  function stemsUpdate() {
    if (!stems || reduced.matches) { stemEls.forEach(s => s.style.removeProperty('--m')); return; }
    const r = stems.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const p = (innerHeight - r.top) / (innerHeight + r.height);
    stemEls.forEach((s, i) => {
      const m = Math.sin(p * Math.PI * 2 + i * .72) * 22 + Math.cos(p * Math.PI + i * .34) * 10;
      s.style.setProperty('--m', m.toFixed(1) + 'px');
    });
  }

  // ---------- 关于我：命令行逐字打出 ----------
  const term = document.querySelector('.term');
  if (term && 'IntersectionObserver' in window && !reduced.matches) {
    const lines = [...term.querySelectorAll('.ln')];
    const cmds = lines.map(l => l.classList.contains('out') ? null : l.lastChild.textContent);
    lines.forEach((l, i) => { if (cmds[i] != null) l.lastChild.textContent = ''; });
    document.documentElement.classList.add('typing');
    const tio = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return;
      tio.disconnect();
      let i = 0;
      const next = () => {
        lines.forEach(l => l.classList.remove('caret'));
        if (i >= lines.length) { lines[lines.length - 1].classList.add('caret'); return; }
        const l = lines[i], cmd = cmds[i];
        l.classList.add('shown', 'caret');
        i++;
        if (cmd == null) { setTimeout(next, 380); return; }
        let k = 0;
        const tick = () => {
          l.lastChild.textContent = cmd.slice(0, ++k);
          if (k < cmd.length) setTimeout(tick, 70); else setTimeout(next, 260);
        };
        setTimeout(tick, 300);
      };
      setTimeout(next, 500);
    }, { threshold: .6 });
    tio.observe(term);
  }

  const request = () => { if (!pending) { pending = true; requestAnimationFrame(() => { update(); heroFade(); stackUpdate(); stemsUpdate(); }); } };
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  reduced.addEventListener('change', () => {
    if (reduced.matches) document.querySelectorAll('.reveal, .card').forEach(el => el.classList.add('in'));
    setDrum(false);
    request();
  });
  addEventListener('hashchange', request);
  request();
})();

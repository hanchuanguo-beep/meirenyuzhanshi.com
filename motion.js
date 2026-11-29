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


  // ---------- 文章：卡片进入视野时依次叠上来；左侧目录跟随 ----------
  const stackSec = document.querySelector('.stack-section');
  const cards = stackSec ? [...stackSec.querySelectorAll('.card')] : [];
  const stackLinks = stackSec ? [...stackSec.querySelectorAll('.stack-nav a')] : [];
  if (cards.length && 'IntersectionObserver' in window && !reduced.matches) {
    document.documentElement.classList.add('cards-in');
    cards.forEach((c, i) => c.style.setProperty('--d', i * 0.12 + 's'));
    const cio = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); cio.unobserve(e.target); }
    }), { rootMargin: '0px 0px -10% 0px' });
    cards.forEach(c => cio.observe(c));
  }
  function stackUpdate() {
    if (!stackLinks.length) return;
    const mid = innerHeight * 0.45;
    let active = 0;
    cards.forEach((c, i) => { if (c.getBoundingClientRect().top < mid) active = i; });
    stackLinks.forEach((a, i) => a.classList.toggle('on', i === active));
  }
  stackLinks.forEach((a, i) => a.addEventListener('click', e => {
    e.preventDefault();
    cards[i].scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'center' });
  }));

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
    request();
  });
  addEventListener('hashchange', request);
  request();
})();

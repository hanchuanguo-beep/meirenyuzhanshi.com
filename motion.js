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
    const groups = [...document.querySelectorAll('.section')].map(sec =>
      [sec.querySelector('h2'), ...sec.querySelectorAll('.entry-list > li, .about-lead, .beliefs > li')]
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

  const request = () => { if (!pending) { pending = true; requestAnimationFrame(() => { update(); heroFade(); }); } };
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  reduced.addEventListener('change', () => {
    if (reduced.matches) document.querySelectorAll('.reveal').forEach(el => el.classList.add('in'));
    request();
  });
  addEventListener('hashchange', request);
  request();
})();

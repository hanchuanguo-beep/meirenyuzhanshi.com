/* 文字生长：线稿藤蔓、叶子和小花从文字里长出来。纯 Canvas 2D，无依赖。 */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const PUNCT = /[，。、！？；：“”‘’（）《》…,.!?;:()"']/;

  const PALETTE = {
    paper: '#F4EFE4',
    ink: '#25231F',
    stem: '#5B6447',
    leafFill: '#ECE7D6',
    flower: '#C2553A',
    petalFill: '#F4DCCF',
    core: '#25231F'
  };

  /* ---------- 工具 ---------- */
  function rngFrom(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(a, b) {
    let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b + 0x632be5ab) | 0, 0xc2b2ae35);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12; h = Math.imul(h, 0x297a2d39);
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const easeOut = t => { t = clamp(t, 0, 1); return 1 - (1 - t) ** 3; };
  const easeOutInv = p => 1 - Math.cbrt(1 - clamp(p, 0, 1));
  const springIn = t => (t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(13 * t));
  const smoothstep = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const range = (r, a, b) => a + (b - a) * r();

  let uid = 1;

  /* ---------- 几何：藤蔓 ---------- */
  function vinePts(rng, o) {
    const n = 32, step = o.len / n;
    const amp = range(rng, 0.25, 0.65) * o.curv;
    const waves = range(rng, 1, 2.4);
    const bend = range(rng, -0.5, 0.5);
    const ph = rng() * TAU;
    const pts = [{ x: o.x, y: o.y }];
    let x = o.x, y = o.y, h = o.dir;
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      h = o.dir + bend * u + amp * Math.sin(u * Math.PI * waves + ph) * Math.min(1, 3 * u);
      x += Math.cos(h) * step; y += Math.sin(h) * step;
      pts.push({ x, y });
    }
    return pts;
  }

  function appendCurl(rng, pts) {
    const a = pts[pts.length - 2], b = pts[pts.length - 1];
    let h = Math.atan2(b.y - a.y, b.x - a.x);
    let st = Math.hypot(b.x - a.x, b.y - a.y) * 1.1;
    const side = rng() < 0.5 ? -1 : 1;
    let x = b.x, y = b.y;
    for (let k = 0; k < 16; k++) {
      h += side * (0.3 + k * 0.035);
      st *= 0.93;
      x += Math.cos(h) * st; y += Math.sin(h) * st;
      pts.push({ x, y });
    }
  }

  function bezierPts(p0, p1, p2, p3, n) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, m = 1 - t;
      out.push({
        x: m * m * m * p0.x + 3 * m * m * t * p1.x + 3 * m * t * t * p2.x + t * t * t * p3.x,
        y: m * m * m * p0.y + 3 * m * m * t * p1.y + 3 * m * t * t * p2.y + t * t * t * p3.y
      });
    }
    return out;
  }

  function tipSize(rng, tip, W, kind) {
    if (tip === 'flower') return range(rng, 0.15, 0.27) * W.bloom * (kind === 'branch' ? 0.75 : 1);
    if (tip === 'bud') return range(rng, 0.09, 0.14);
    return range(rng, 0.14, 0.26);
  }

  function pickTip(rng, flowerChance) {
    if (rng() < flowerChance) return 'flower';
    const r = rng();
    return r < 0.4 ? 'bud' : r < 0.6 ? 'leaf' : 'curl';
  }

  function finishStem(rng, pts, o, W) {
    if (o.tip === 'curl') appendCurl(rng, pts);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    }
    const total = cum[cum.length - 1] || 0.001;

    const segs = [];
    let layer = o.layer !== undefined ? o.layer : (rng() < 0.5 ? 0 : 1);
    if (o.noWeave) {
      segs.push([0, 1, layer]);
    } else {
      const cuts = [];
      const nc = 1 + Math.floor(rng() * 3);
      for (let i = 0; i < nc; i++) cuts.push(range(rng, 0.15, 0.85));
      cuts.sort((a, b) => a - b);
      let a = 0;
      for (const c of cuts) {
        if (c <= a) continue;
        const gap = rng() < 0.3 ? range(rng, 0.02, 0.045) : 0;
        segs.push([a, c, layer]);
        layer ^= 1;
        a = c + gap;
      }
      segs.push([Math.min(a, 0.99), 1, layer]);
    }

    const stem = {
      id: uid++, pts, cum, total, segs,
      delay: o.delay,
      dur: Math.max(380, o.len * 680),
      width: o.width || 0.014,
      kind: o.kind || 'main',
      bridgeTo: o.bridgeTo || null,
      leaves: [],
      tip: null
    };

    if (!o.noLeaves) {
      const nl = Math.floor(rng() * 2.6 * W.leafy);
      let side = rng() < 0.5 ? -1 : 1;
      for (let i = 0; i < nl; i++) {
        stem.leaves.push({
          id: uid++,
          at: range(rng, 0.25, 0.82),
          side,
          ang: range(rng, 0.55, 1.0),
          len: range(rng, 0.13, 0.28) * (stem.kind === 'branch' ? 0.8 : 1),
          bend: range(rng, -0.6, 0.6)
        });
        side = -side;
      }
    }

    if (o.tip && o.tip !== 'curl') {
      stem.tip = {
        id: uid++,
        type: o.tip,
        size: o.tipSize || tipSize(rng, o.tip, W, stem.kind),
        rot: range(rng, -0.5, 0.5),
        petals: rng() < 0.6 ? 5 : 6,
        ph: rng() * TAU,
        bend: range(rng, -0.5, 0.5)
      };
    }
    return stem;
  }

  function layerAt(stem, f) {
    for (const s of stem.segs) if (f >= s[0] && f <= s[1]) return s[2];
    return stem.segs[stem.segs.length - 1][2];
  }

  function pointAt(stem, f) {
    const L = clamp(f, 0, 1) * stem.total, c = stem.cum, p = stem.pts;
    let i = 1;
    while (i < c.length - 1 && c[i] < L) i++;
    const a = p[i - 1], b = p[i];
    const seg = c[i] - c[i - 1] || 1;
    const t = clamp((L - c[i - 1]) / seg, 0, 1);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  function subPts(stem, a, b) {
    const out = [pointAt(stem, a / stem.total)];
    const c = stem.cum, p = stem.pts;
    for (let i = 1; i < p.length; i++) if (c[i] > a && c[i] < b) out.push(p[i]);
    out.push(pointAt(stem, b / stem.total));
    return out;
  }

  /* ---------- 绘制基元 ---------- */
  function strokeSmooth(ctx, pts) {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
    }
    const l = pts[pts.length - 1];
    ctx.lineTo(l.x, l.y);
    ctx.stroke();
  }

  function closedSmooth(ctx, pts) {
    const n = pts.length;
    ctx.beginPath();
    const m0 = { x: (pts[n - 1].x + pts[0].x) / 2, y: (pts[n - 1].y + pts[0].y) / 2 };
    ctx.moveTo(m0.x, m0.y);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
    }
    ctx.closePath();
  }

  function drawLeaf(ctx, x, y, ang, len, bend, lw) {
    if (len < 1.2) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    const N = 16, top = [], bot = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const cx = u * len, cy = bend * 0.15 * len * u * u;
      const hw = 0.27 * len * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.9);
      top.push({ x: cx, y: cy - hw });
      bot.push({ x: cx, y: cy + hw });
    }
    closedSmooth(ctx, top.concat(bot.slice(1, -1).reverse()));
    ctx.fillStyle = PALETTE.leafFill;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = PALETTE.stem;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.06 * len, 0);
    ctx.quadraticCurveTo(0.45 * len, bend * 0.15 * len * 0.2, 0.8 * len, bend * 0.15 * len * 0.64);
    ctx.lineWidth = lw * 0.7;
    ctx.stroke();
    ctx.restore();
  }

  function drawBud(ctx, x, y, ang, len, lw) {
    if (len < 1.2) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.strokeStyle = PALETTE.stem;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.15 * len, -0.32 * len, 0.38 * len, -0.3 * len);
    ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.15 * len, 0.32 * len, 0.38 * len, 0.3 * len);
    ctx.stroke();
    const N = 12, top = [], bot = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const hw = 0.3 * len * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.5)), 0.8);
      top.push({ x: u * len, y: -hw });
      bot.push({ x: u * len, y: hw });
    }
    closedSmooth(ctx, top.concat(bot.slice(1, -1).reverse()));
    ctx.fillStyle = PALETTE.petalFill;
    ctx.fill();
    ctx.strokeStyle = PALETTE.flower;
    ctx.stroke();
    ctx.restore();
  }

  function drawFlower(ctx, x, y, R, tip, ageMs, face) {
    if (R < 1.5) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tip.rot + face * 0.3);
    ctx.scale(1, 0.84);
    const n = tip.petals;
    const lw = Math.max(0.9, R * 0.055);
    ctx.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      const s = springIn((ageMs - i * 70) / 1000);
      if (s <= 0) continue;
      const len = R * s;
      const a = (i / n) * TAU + tip.ph + (1 - Math.min(s, 1)) * 0.5;
      const N = 12, top = [], bot = [];
      for (let k = 0; k <= N; k++) {
        const v = k / N;
        const hw = 0.42 * R * s * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.6)), 0.85) *
          (1 + 0.07 * Math.sin(7 * v + tip.ph + i));
        top.push({ x: v * len, y: -hw });
        bot.push({ x: v * len, y: hw });
      }
      ctx.save();
      ctx.rotate(a);
      closedSmooth(ctx, top.concat(bot.slice(1, -1).reverse()));
      ctx.fillStyle = PALETTE.petalFill;
      ctx.fill();
      ctx.lineWidth = lw;
      ctx.strokeStyle = PALETTE.flower;
      ctx.stroke();
      if (R > 8 && s > 0.5) {
        const p = Math.min(1, (s - 0.5) * 2);
        ctx.beginPath();
        ctx.moveTo(0.22 * len, 0);
        ctx.lineTo((0.22 + 0.42 * p) * len, 0);
        ctx.lineWidth = lw * 0.6;
        ctx.stroke();
      }
      ctx.restore();
    }
    const c = easeOut((ageMs - n * 70 - 80) / 500);
    if (c > 0) {
      ctx.fillStyle = PALETTE.core;
      ctx.beginPath();
      ctx.arc(0, 0, 0.13 * R * c, 0, TAU);
      ctx.fill();
      if (R >= 9) {
        for (let i = 0; i < 8; i++) {
          if (c < i / 8) break;
          const a = (i / 8) * TAU + tip.ph;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 0.25 * R, Math.sin(a) * 0.25 * R, 0.035 * R, 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  /* ---------- 花园 ---------- */
  class Garden {
    constructor(canvas, opts) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.o = Object.assign({
        sizeFrac: 0.24,
        maxWidth: 0.8,
        centerY: 0.5,
        caret: true,
        plant: true,
        fontFamily: '"SerifSC", "Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", "SimSun", serif',
        seed: (Math.random() * 1e9) >>> 0
      }, opts || {});
      this.letters = [];
      this.plants = [];
      this.S = 0;
      this.Starget = 0;
      this.word = 0;
      this.widths = new Map();
      this.pointer = null;
      this.lastKey = -1e9;
      this.caretAlpha = 1;
      this.caretHideAt = Infinity;
      this.running = false;
      this.onScreen = true;
      this.reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
      this.reduced = this.reducedQuery.matches;
      this.reducedQuery.addEventListener('change', e => { this.reduced = e.matches; });
      this._frame = this._frame.bind(this);

      this.resize();
      new ResizeObserver(() => this.resize()).observe(canvas);
      this._bindPointer();

      if ('IntersectionObserver' in window) {
        new IntersectionObserver(es => {
          this.onScreen = es[es.length - 1].isIntersecting;
          this._sync();
        }).observe(canvas);
      }
      document.addEventListener('visibilitychange', () => this._sync());
      this._sync();
    }

    now() { return performance.now(); }

    _sync() {
      const want = this.onScreen && !document.hidden;
      if (want && !this.running) {
        this.running = true;
        this.lastT = 0;
        requestAnimationFrame(this._frame);
      } else if (!want) {
        this.running = false;
      }
    }

    fontsReady() {
      this.widths.clear();
      this.layout(true);
    }

    font(S) { return '600 ' + S + 'px ' + this.o.fontFamily; }

    charW(ch) {
      if (this.widths.has(ch)) return this.widths.get(ch);
      this.ctx.font = this.font(100);
      let w = this.ctx.measureText(ch).width / 100;
      if (ch === ' ') w *= 1.4;
      else if (/[，。、；：！？]/.test(ch)) w *= 0.55; /* 全角标点收窄，避免字距过空 */
      this.widths.set(ch, w);
      return w;
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      this.W = r.width; this.H = r.height; this.dpr = dpr;
      this.canvas.width = Math.round(r.width * dpr);
      this.canvas.height = Math.round(r.height * dpr);
      this.layout(true);
    }

    live() { return this.letters.filter(l => !l.dead); }

    /* 排版：单行优先，太小就在空格/标点处折行 */
    layout(snap) {
      if (!this.W) return;
      const live = this.live();
      const narrow = this.W < 600;
      const maxW = this.W * (narrow ? 0.86 : this.o.maxWidth);
      const S0 = this.H * this.o.sizeFrac;
      const lh = 1.9;

      const chunks = [];
      let cur = [];
      for (const l of live) {
        cur.push(l);
        if (l.space || l.punct) { chunks.push(cur); cur = []; }
      }
      if (cur.length) chunks.push(cur);

      const lineW = line => {
        let end = line.length;
        while (end > 0 && line[end - 1].space) end--;
        let w = 0;
        for (let i = 0; i < end; i++) w += this.charW(line[i].ch);
        return w;
      };
      const wrap = (size, split) => {
        const lim = maxW / size, lines = [];
        let line = [];
        for (const ch of chunks) {
          const cw = lineW(ch);
          if (line.length && lineW(line.concat(ch)) > lim) { lines.push(line); line = []; }
          if (cw > lim && split) {
            for (const l of ch) {
              if (line.length && lineW(line.concat([l])) > lim) { lines.push(line); line = []; }
              line.push(l);
            }
          } else {
            line = line.concat(ch);
          }
        }
        if (line.length) lines.push(line);
        return lines;
      };

      const total = lineW(live) || 1;
      let S = Math.min(S0, maxW / total);
      let lines = [live];
      const minSingle = this.H * (narrow ? 0.15 : 0.1);
      if (S < minSingle && chunks.length > 1) {
        /* 先只在空格/标点处断行；字号仍太小时才允许拆开词 */
        const fit = split => {
          let lo = this.H * 0.03, hi = S0;
          for (let i = 0; i < 22; i++) {
            const mid = (lo + hi) / 2;
            const ls = wrap(mid, split);
            const ok = ls.every(l => lineW(l) * mid <= maxW) && ls.length * lh * mid <= this.H * 0.82;
            if (ok) lo = mid; else hi = mid;
          }
          return lo;
        };
        const whole = fit(false);
        const split = whole < this.H * 0.045;
        S = Math.max(S, split ? fit(true) : whole);
        lines = S === Math.min(S0, maxW / total) ? [live] : wrap(S, split);
      }
      if (!live.length) S = S0;

      this.Starget = S;
      const n = lines.length;
      lines.forEach((line, k) => {
        const w = lineW(line) * S;
        let x = (this.W - w) / 2;
        const y = this.H * this.o.centerY + (k - (n - 1) / 2) * lh * S + 0.33 * S;
        for (const l of line) {
          const cw = this.charW(l.ch);
          l.w = cw;
          l.tx = x + (cw * S) / 2;
          l.ty = y;
          l.line = k;
          x += cw * S;
        }
      });
      if (snap) {
        this.S = S;
        for (const l of live) { l.x = l.tx; l.y = l.ty; }
      }
    }

    wordParams(word) {
      const r = rngFrom(hash2(this.o.seed, word) * 4294967296);
      return {
        flower: range(r, 0.3, 0.5),
        leafy: range(r, 0.7, 1.3),
        lean: range(r, -0.3, 0.3),
        bloom: range(r, 0.9, 1.25),
        curv: range(r, 0.8, 1.3),
        bridge: Math.min(0.9, range(r, 0.4, 0.75))
      };
    }

    grow(L, prev) {
      const rng = rngFrom(L.seed);
      const W = this.wordParams(L.word);
      const w = L.w;
      const stems = [];
      const add = o => {
        const s = finishStem(rng, vinePts(rng, Object.assign({ curv: W.curv }, o)), o, W);
        stems.push(s);
        if (!o.noBranch && rng() < 0.3) {
          const f = range(rng, 0.35, 0.7);
          const p = pointAt(s, f), q = pointAt(s, f + 0.03);
          const dir = Math.atan2(q.y - p.y, q.x - p.x) + (rng() < 0.5 ? -1 : 1) * range(rng, 0.5, 0.9);
          const bo = {
            x: p.x, y: p.y, dir, curv: W.curv,
            len: s.total * range(rng, 0.35, 0.55),
            delay: s.delay + s.dur * easeOutInv(f),
            width: s.width * 0.8,
            tip: pickTip(rng, W.flower * 0.8),
            kind: 'branch',
            layer: layerAt(s, f)
          };
          stems.push(finishStem(rng, vinePts(rng, bo), bo, W));
        }
      };

      const nUp = rng() < 0.45 ? 2 : 1;
      for (let i = 0; i < nUp; i++) {
        add({
          x: range(rng, -0.35, 0.35) * w,
          y: range(rng, -0.55, -0.1),
          dir: -Math.PI / 2 + W.lean * 0.5 + range(rng, -0.4, 0.4),
          len: range(rng, 0.55, 1.05),
          delay: 40 + i * 140,
          tip: L.firstInWord && i === 0 ? 'flower' : pickTip(rng, W.flower)
        });
      }
      if (rng() < 0.38) {
        const r = rng();
        add({
          x: range(rng, -0.3, 0.3) * w,
          y: range(rng, -0.45, -0.1),
          dir: Math.PI / 2 + range(rng, -0.5, 0.5),
          len: range(rng, 0.3, 0.6),
          delay: 160,
          tip: r < 0.5 ? 'leaf' : r < 0.75 ? 'bud' : 'curl',
          noBranch: true
        });
      }
      if (prev && prev.word === L.word && !prev.space && !prev.punct && rng() < W.bridge && this.Starget) {
        const dx = (prev.tx - L.tx) / this.Starget;
        const p0 = { x: range(rng, -0.2, 0.1) * w, y: range(rng, -0.6, -0.1) };
        const p3 = { x: dx + range(rng, -0.1, 0.2) * prev.w, y: range(rng, -0.6, -0.1) };
        const bulge = (rng() < 0.5 ? -1 : 1) * range(rng, 0.35, 0.7);
        let pts = bezierPts(p0, { x: p0.x + dx * 0.3, y: p0.y + bulge }, { x: p3.x - dx * 0.3, y: p3.y + bulge }, p3, 32);
        if (rng() < 0.45) pts = pts.slice(0, Math.round(pts.length * range(rng, 0.7, 0.9)));
        const r = rng();
        const tip = r < 0.5 ? 'curl' : r < 0.75 ? 'leaf' : 'flower';
        stems.push(finishStem(rng, pts, { delay: 90, tip, len: Math.abs(dx), bridgeTo: prev }, W));
      }
      if (L.firstInWord) {
        add({
          x: -0.3 * w, y: range(rng, -0.5, -0.2),
          dir: Math.PI + range(rng, -0.5, 0.3),
          len: range(rng, 0.4, 0.7), delay: 120, tip: 'curl', noBranch: true
        });
      }
      L.stems = stems;
      const to = {
        x: 0.25 * w, y: range(rng, -0.5, -0.2),
        dir: rng() < 0.5 ? -0.7 : 0.7,
        len: range(rng, 0.4, 0.65), delay: 0, tip: 'curl',
        noBranch: true, noLeaves: true, kind: 'tendril', curv: W.curv
      };
      L.tendril = finishStem(rng, vinePts(rng, to), to, W);
    }

    burst(L) {
      if (!L || L.cut || L.space || L.punct || L.dead) return;
      const rng = rngFrom(L.seed ^ 0x5bd1e995);
      const W = this.wordParams(L.word);
      const n = 1 + Math.floor(rng() * 3);
      const base = this.now() - L.born;
      for (let i = 0; i < n; i++) {
        const o = {
          x: range(rng, 0, 0.3) * L.w,
          y: range(rng, -0.5, -0.2),
          dir: -Math.PI / 2 + 0.55 + (i - (n - 1) / 2) * 0.45 + range(rng, -0.15, 0.15),
          len: range(rng, 0.4, 0.8),
          delay: base + i * 110,
          tip: i === 0 || rng() < 0.5 ? 'flower' : 'bud',
          kind: 'burst', curv: W.curv
        };
        L.stems.push(finishStem(rng, vinePts(rng, o), o, W));
      }
      L.cut = true;
    }

    uncut(L) {
      if (!L || !L.cut) return;
      L.stems = L.stems.filter(s => s.kind !== 'burst');
      L.cut = false;
      L.lastSince = 0;
    }

    add(ch) {
      if (ch === '\n' || ch === '\r') { this.clear(); return; }
      const t = this.now();
      this.lastKey = t;
      const space = /\s/.test(ch);
      const punct = PUNCT.test(ch);
      const prev = this.live().pop();
      if ((space || punct) && prev) this.burst(prev);
      const L = {
        ch: space ? ' ' : ch, space, punct,
        seed: (hash2(this.o.seed, this.letters.length * 7919 + this.word) * 4294967296) >>> 0,
        word: this.word,
        firstInWord: !prev || prev.space || prev.punct,
        born: t, dead: 0,
        lean: { x: 0, y: 0 },
        stems: [], tendril: null, cut: false, lastSince: 0,
        idx: this.letters.length
      };
      this.letters.push(L);
      this.layout(false);
      L.x = L.tx; L.y = L.ty;
      if (!this.S) this.S = this.Starget;
      if (!space && !punct) this.grow(L, prev);
      if (space || punct) this.word++;
    }

    type(text) { for (const ch of text) this.add(ch); }

    wither() {
      const L = this.live().pop();
      if (!L) return;
      const t = this.now();
      this.lastKey = t;
      L.dead = t;
      const rest = this.live();
      const prev = rest[rest.length - 1];
      if ((L.space || L.punct) && prev) this.uncut(prev);
      this.word = L.word;
      this.layout(false);
    }

    clear() {
      const live = this.live();
      const t = this.now();
      live.reverse().forEach((l, i) => { l.dead = t + i * 30; });
      this.word++;
      this.lastKey = t;
      this.layout(false);
    }

    finish() {
      this.burst(this.live().pop());
      this.caretHideAt = this.now() + 1800;
    }

    typeOut(text, o) {
      o = Object.assign({ delay: 500, interval: 240 }, o || {});
      const chars = [...text];
      if (this.reduced) {
        chars.forEach(c => this.add(c));
        this.finish();
        return;
      }
      chars.forEach((c, i) => setTimeout(() => {
        this.add(c);
        if (i === chars.length - 1) setTimeout(() => this.finish(), 420);
      }, o.delay + i * o.interval));
    }

    plant(x, y) {
      if (!this.o.plant) return;
      const t = this.now();
      if (t - (this.lastPlant || 0) < 350) return;
      this.lastPlant = t;
      const P = {
        free: true, ch: '', x, y, tx: x, ty: y, w: 0.3,
        seed: (Math.random() * 4294967296) >>> 0,
        born: t, dead: 0, lean: { x: 0, y: 0 }, idx: 0, sizeK: 0.7,
        stems: []
      };
      const rng = rngFrom(P.seed);
      const W = { flower: 1, leafy: 0.8, lean: 0, bloom: 1, curv: 0.8, bridge: 0 };
      const o = {
        x: 0, y: 0, dir: -Math.PI / 2 + range(rng, -0.3, 0.3),
        len: range(rng, 0.3, 0.5), delay: 0, tip: 'flower',
        noWeave: true, layer: 1, noBranch: true, curv: 0.8
      };
      P.stems.push(finishStem(rng, vinePts(rng, o), o, W));
      if (rng() < 0.4) {
        const o2 = Object.assign({}, o, { dir: -Math.PI / 2 + (rng() < 0.5 ? -0.6 : 0.6), len: o.len * 0.6, delay: 140, tip: 'bud' });
        P.stems.push(finishStem(rng, vinePts(rng, o2), o2, W));
      }
      this.plants.push(P);
      const alive = this.plants.filter(p => !p.dead);
      if (alive.length > 12) alive[0].dead = t;
    }

    _bindPointer() {
      const c = this.canvas;
      const pos = e => {
        const r = c.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      c.addEventListener('pointermove', e => {
        if (e.pointerType === 'mouse' || e.buttons) this.pointer = pos(e);
      });
      c.addEventListener('pointerdown', e => { this.pointer = pos(e); });
      c.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') this.pointer = null; });
      c.addEventListener('pointerleave', () => { this.pointer = null; });
      c.addEventListener('pointercancel', () => { this.pointer = null; });
      c.addEventListener('click', e => { const p = pos(e); this.plant(p.x, p.y); });
    }

    _frame(t) {
      if (!this.running) return;
      requestAnimationFrame(this._frame);
      const dt = Math.min(64, this.lastT ? t - this.lastT : 16);
      this.lastT = t;
      this.update(dt, t);
      this.draw(t);
    }

    update(dt, t) {
      const k = 1 - Math.exp(-dt / 80);
      if (this.reduced) {
        this.S = this.Starget;
      } else {
        this.S += (this.Starget - this.S) * k;
      }
      const leanK = 1 - Math.pow(0.93, dt / 16.7);
      const S = this.S;
      const all = this.letters.concat(this.plants);
      for (const L of all) {
        if (!L.free && !L.dead) {
          if (this.reduced) { L.x = L.tx; L.y = L.ty; }
          else { L.x += (L.tx - L.x) * k; L.y += (L.ty - L.y) * k; }
        }
        let tx = 0, ty = 0;
        if (this.pointer && !this.reduced) {
          const dx = this.pointer.x - L.x, dy = this.pointer.y - (L.y - 0.6 * S);
          const d = Math.hypot(dx, dy), reach = Math.max(240, 3.2 * S);
          if (d < reach && d > 0.001) {
            const m = smoothstep(1 - d / reach);
            tx = (dx / d) * m; ty = (dy / d) * m;
          }
        }
        L.lean.x += (tx - L.lean.x) * leanK;
        L.lean.y += (ty - L.lean.y) * leanK;
      }
      const gone = L => L.dead && (this.reduced || t - L.dead > 300);
      this.letters = this.letters.filter(L => !gone(L));
      for (const p of this.plants) if (!p.dead && t - p.born > 40000) p.dead = t;
      this.plants = this.plants.filter(p => !(p.dead && t - p.dead > 600));

      const live = this.live();
      for (let i = 0; i < live.length; i++) {
        const L = live[i], nx = live[i + 1];
        const isLast = !L.space && !L.punct && !L.cut && (!nx || nx.word !== L.word || nx.space || nx.punct);
        if (isLast && !L.lastSince) L.lastSince = t;
        if (!isLast) L.lastSince = 0;
      }
    }

    /* 字的局部坐标（以字号为单位，原点在字底中心）→ 屏幕坐标 */
    P(L, ux, uy, k, t, S, b) {
      const x = ux * k, y = uy * k;
      let dx = 0, dy = 0;
      if (!this.reduced) {
        const h = clamp(-y, 0, 2.5);
        const lf = 0.5 * h * h + 0.5 * h;
        dx += L.lean.x * 0.1 * lf;
        dy += L.lean.y * 0.05 * lf;
        dx += Math.sin(t * 0.0012 + L.x * 0.004 + h * 1.3) * 0.012 * h;
        const a = (t - L.born) / 1000;
        if (a < 2.5 && a > 0) {
          const e = Math.exp(-3.2 * a), s = L.idx % 2 ? 1 : -1;
          dx += s * 0.07 * h * e * Math.sin(11 * a);
          dy += 0.035 * h * e * Math.sin(11 * a + 1.2);
        }
      }
      return { x: L.x + (x + dx) * S + b.x, y: L.y + (y + dy) * S + b.y };
    }

    boil(id, t, S) {
      if (this.reduced) return { x: 0, y: 0 };
      const f = Math.floor(t / 120), amp = Math.max(0.5, 0.008 * S);
      return { x: (hash2(id, f) - 0.5) * 2 * amp, y: (hash2(id + 31337, f) - 0.5) * 2 * amp };
    }

    drawStem(ctx, L, st, layer, t, S, k, age, extraP) {
      const a = age - st.delay;
      if (a <= 0) return;
      let p = this.reduced ? 1 : easeOut(a / st.dur);
      if (extraP !== undefined) p = Math.min(p, extraP);
      const vis = p * st.total;
      const b = this.boil(st.id, t, S);
      const P = (q) => this.P(L, q.x, q.y, k, t, S, b);
      const lw = Math.max(1, st.width * S * k);
      ctx.strokeStyle = PALETTE.stem;
      ctx.lineWidth = lw;
      for (const seg of st.segs) {
        if (seg[2] !== layer) continue;
        const s0 = seg[0] * st.total, s1 = Math.min(seg[1] * st.total, vis);
        if (s1 <= s0) continue;
        strokeSmooth(ctx, subPts(st, s0, s1).map(P));
      }
      const leafLw = Math.max(0.8, 0.008 * S * k);
      for (const lf of st.leaves) {
        if (layerAt(st, lf.at) !== layer || p < lf.at) continue;
        const reach = this.reduced ? -1e9 : st.dur * easeOutInv(lf.at);
        const s = this.reduced ? 1 : springIn((a - reach) / 1000);
        const p0 = P(pointAt(st, lf.at)), p1 = P(pointAt(st, lf.at + 0.02));
        const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x) + lf.side * lf.ang;
        drawLeaf(ctx, p0.x, p0.y, ang, lf.len * S * k * s, lf.bend, leafLw);
      }
      if (st.tip && p >= 0.999 && layerAt(st, 1) === layer) {
        const tipStart = st.dur * 0.85;
        const ta = this.reduced ? 1e6 : a - tipStart;
        if (ta > 0) {
          const e = P(pointAt(st, 1)), e0 = P(pointAt(st, 0.97));
          const ang = Math.atan2(e.y - e0.y, e.x - e0.x);
          const tip = st.tip;
          if (tip.type === 'flower') {
            drawFlower(ctx, e.x, e.y, tip.size * S * k, tip, ta, L.lean.x);
          } else if (tip.type === 'bud') {
            drawBud(ctx, e.x, e.y, ang, tip.size * S * k * springIn(ta / 1000), leafLw);
          } else if (tip.type === 'leaf') {
            drawLeaf(ctx, e.x, e.y, ang, tip.size * S * k * springIn(ta / 1000), tip.bend, leafLw);
          }
        }
      }
    }

    drawLetterGarden(ctx, L, layer, t) {
      const S = L.free ? this.Starget * L.sizeK || 40 : this.S;
      const k = L.dead ? 1 - easeOut((t - L.dead) / (L.free ? 600 : 260)) : 1;
      if (k <= 0) return;
      const age = this.reduced ? 1e6 : t - L.born;
      for (const st of L.stems) {
        if (st.bridgeTo && (st.bridgeTo.dead || st.bridgeTo.line !== L.line)) continue;
        this.drawStem(ctx, L, st, layer, t, S, k, age);
      }
      if (L.tendril && L.lastSince && !L.dead) {
        const since = this.reduced ? 1e6 : t - Math.max(L.lastSince, L.born) - 150;
        const p = easeOut(since / 450);
        if (p > 0) this.drawStem(ctx, L, L.tendril, layer, t, S, k, 1e6, p);
      }
    }

    draw(t) {
      const ctx = this.ctx, d = this.dpr;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.clearRect(0, 0, this.W, this.H);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const S = this.S;

      for (const L of this.letters) this.drawLetterGarden(ctx, L, 0, t);
      for (const P of this.plants) this.drawLetterGarden(ctx, P, 0, t);

      ctx.font = this.font(S);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = PALETTE.ink;
      for (const L of this.letters) {
        if (L.space) continue;
        let a = this.reduced ? 1 : clamp((t - L.born) / 160, 0, 1);
        if (L.dead) a *= 1 - clamp((t - L.dead) / 260, 0, 1);
        if (a <= 0) continue;
        ctx.globalAlpha = a;
        ctx.fillText(L.ch, L.x, L.y);
      }
      ctx.globalAlpha = 1;

      for (const L of this.letters) this.drawLetterGarden(ctx, L, 1, t);
      for (const P of this.plants) this.drawLetterGarden(ctx, P, 1, t);

      this.drawCaret(ctx, t, S);
    }

    drawCaret(ctx, t, S) {
      if (!this.o.caret) return;
      let alpha = 1;
      if (t > this.caretHideAt) alpha = 1 - clamp((t - this.caretHideAt) / 500, 0, 1);
      if (alpha <= 0) return;
      const blinkOn = t - this.lastKey < 500 || Math.floor(t / 530) % 2 === 0;
      if (!blinkOn) return;
      const live = this.live();
      const last = live[live.length - 1];
      let x, y;
      if (last) {
        x = last.x + (last.w * S) / 2 + 0.07 * S;
        y = last.y - 0.36 * S;
      } else {
        x = this.W / 2;
        y = this.H * this.o.centerY;
      }
      const h = 0.82 * S, w = Math.max(2, 0.03 * S);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
      ctx.globalAlpha = 1;
    }
  }

  window.TextGarden = {
    create(canvas, opts) {
      const g = new Garden(canvas, opts);
      if (document.fonts && document.fonts.load) {
        const fam = g.o.fontFamily.split(',')[0];
        document.fonts.load('600 100px ' + fam, '你好').then(() => g.fontsReady(), () => {});
      }
      return g;
    }
  };
})();

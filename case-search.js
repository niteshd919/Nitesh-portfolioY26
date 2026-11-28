/* ==========================================================================
   NITESH DIXIT — The First Query ("Maker's"). Plain JS, no dependencies.
   The essay is a climb: nine stages from sea level to a 3,000 m summit. The
   route and every stage's elevation are in the HTML; this runs what moves.

   1. The altimeter   the reader's altitude, from where the middle of the
                      window sits between two stages (wide screens only)
   2. The search loop six stations wired by script, so the arrows always meet
                      the boxes; queries run round it while it is in view
   3. Autosuggest     types, opens, arrows down the list, enters, again
   4. Query cards     each shopper's query types itself into its field
   5. The glance      the eyes-off-road budget runs like a timer
   6. Play once       figures that show what they describe as they arrive
   Without script, or with reduced motion, every figure is shown as it ends.
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, scope = document) => scope.querySelector(sel);
  const $$ = (sel, scope = document) => Array.from(scope.querySelectorAll(sel));
  const byId = (id) => document.getElementById(id);
  const f1 = (n) => n.toFixed(1);
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const easeInOut = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  const later = (fn, ms) => window.setTimeout(fn, ms);
  const motionOK = window.matchMedia('(prefers-reduced-motion: no-preference)');
  const wide = window.matchMedia('(min-width: 1025px)');
  const canWatch = 'IntersectionObserver' in window;

  // Tell onChange whenever el comes into view or leaves it.
  function watch(el, onChange, threshold = 0.35) {
    if (!el) return;
    if (!canWatch) { onChange(true); return; }
    new IntersectionObserver(([entry]) => onChange(entry.isIntersecting), { threshold }).observe(el);
  }


  /* 1. The altimeter ------------------------------------------------------ */
  const stages = $$('[data-stage]').map((el) => {
    const level = $('.gate-level span', el);
    return {
      el,
      elev: Number(el.dataset.elev) || 0,
      top: 0,
      name: level ? level.textContent.split('·').pop().trim() : '',
    };
  });
  const N = stages.length;
  const MAX = Math.max(1, ...stages.map((s) => s.elev));
  const alt = byId('fqAlt');
  const altRead = alt && $('[data-alt-read]', alt);
  const altFoot = alt && $('[data-alt-foot]', alt);
  const marks = alt ? $$('.alt-marks li', alt) : [];
  const altOn = () => Boolean(alt && N && wide.matches);

  function measure() {
    if (!altOn()) return;
    const sy = window.scrollY;
    stages.forEach((s) => { s.top = s.el.getBoundingClientRect().top + sy; });
  }

  // Between two stage tops the altitude climbs in proportion; past the
  // summit's top it holds at the summit.
  function altitudeAt(mid) {
    if (mid <= stages[0].top) return 0;
    for (let i = 1; i < N; i++) {
      const a = stages[i - 1];
      const b = stages[i];
      if (mid < b.top) return a.elev + (b.elev - a.elev) * ((mid - a.top) / Math.max(1, b.top - a.top));
    }
    return MAX;
  }

  let frame = 0;
  let lastK = -1;
  let lastRead = -1;
  let lastHere = -2;
  function update() {
    frame = 0;
    if (!altOn()) return;
    const mid = window.scrollY + window.innerHeight * 0.5;
    const m = altitudeAt(mid);
    const k = m / MAX;
    if (Math.abs(k - lastK) > 0.0004) {
      lastK = k;
      alt.style.setProperty('--alt', k.toFixed(4));
    }
    const read = Math.round(m / 10) * 10;
    if (read !== lastRead) {
      lastRead = read;
      if (altRead) altRead.textContent = String(read);
    }
    let here = -1;
    stages.forEach((s, i) => { if (mid >= s.top) here = i; });
    if (here !== lastHere) {
      lastHere = here;
      marks.forEach((li, i) => {
        li.classList.toggle('is-passed', i < here);
        li.classList.toggle('is-here', i === here);
      });
      if (altFoot) altFoot.textContent = here < 0 ? 'Sea level' : stages[here].name;
    }
  }
  const request = () => { if (!frame) frame = requestAnimationFrame(update); };
  const remeasure = () => { measure(); request(); };


  /* 2. The search loop ------------------------------------------------------
     Straight runs between neighbours; elbows for the branches through the
     gap between the rows. One query lands first time, one fails and is
     rescued, one is rephrased and lands. */
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const EDGES = [
    { id: 'e1', from: 'entry', to: 'suggest' },
    { id: 'e2', from: 'suggest', to: 'understand' },
    { id: 'e3', from: 'understand', to: 'results' },
    { id: 'relevant', from: 'results', to: 'goal', label: 'relevant' },
    { id: 'zero', from: 'results', to: 'recover', label: 'zero or poor results', fail: true },
    { id: 'related', from: 'recover', to: 'goal', label: 'related path' },
    { id: 'newq', from: 'recover', to: 'suggest', label: 'new query' },
  ];
  const JOURNEYS = [
    ['e1', 'e2', 'e3', 'relevant'],
    ['e1', 'e2', 'e3', 'zero', 'related'],
    ['e1', 'e2', 'e3', 'zero', 'newq', 'e2', 'e3', 'relevant'],
  ];

  function buildLoop() {
    const fig = byId('fqLoop');
    const grid = fig && $('.loop-grid', fig);
    const svg = grid && $('.wires', grid);
    if (!svg) return null;
    const node = (k) => $(`[data-node="${k}"]`, grid);
    const make = (tag, attrs) => {
      const e = document.createElementNS(SVG_NS, tag);
      Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k]));
      return e;
    };
    const head = (id, cls) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" orient="auto" markerUnits="userSpaceOnUse"><path class="wire-head${cls}" d="M2 1.5 9 5 2 8.5"/></marker>`;
    svg.innerHTML = `<defs>${head('fqHead', '')}${head('fqHeadFail', ' is-fail')}</defs>`;

    const wires = {};
    EDGES.forEach((e) => {
      const path = make('path', { class: `wire${e.fail ? ' is-fail' : ''}`, 'marker-end': `url(#${e.fail ? 'fqHeadFail' : 'fqHead'})` });
      svg.appendChild(path);
      let label = null;
      if (e.label) {
        label = make('text', { class: 'wire-label' });
        label.textContent = e.label;
        svg.appendChild(label);
      }
      wires[e.id] = { path, label, edge: e };
    });
    const packet = make('circle', { class: 'packet', r: '5', cx: '0', cy: '0' });
    svg.appendChild(packet);

    let drawn = false;
    function draw() {
      const g = grid.getBoundingClientRect();
      if (!g.width) return;
      drawn = true;
      const box = (k) => {
        const r = node(k).getBoundingClientRect();
        return { l: r.left - g.left, t: r.top - g.top, r: r.right - g.left, b: r.bottom - g.top, w: r.width, h: r.height };
      };
      svg.setAttribute('viewBox', `0 0 ${f1(g.width)} ${f1(g.height)}`);
      EDGES.forEach((e) => {
        const a = box(e.from);
        const b = box(e.to);
        let pts;
        let at = null;
        if (e.id === 'relevant') {
          const x = a.l + a.w * 0.72;
          pts = [[x, a.b], [x, b.t]];
          at = [x - 10, (a.b + b.t) / 2 + 20, 'end']; // under the zero line's corner
        } else if (e.id === 'zero') {
          const x0 = a.l + a.w * 0.28;
          const x1 = b.l + b.w * 0.72;
          const ym = (a.b + b.t) / 2;
          pts = [[x0, a.b], [x0, ym], [x1, ym], [x1, b.t]];
          at = [(x0 + x1) / 2, ym - 9, 'middle'];
        } else if (e.id === 'newq') {
          const x = a.l + a.w * 0.28;
          pts = [[x, a.t], [x, b.b]];
          at = [x - 10, (a.t + b.b) / 2 + 4, 'end'];
        } else {
          const y = a.t + a.h / 2;
          pts = [[a.r, y], [b.l, y]];
          if (e.label) at = [(a.r + b.l) / 2, y - 10, 'middle'];
        }
        const w = wires[e.id];
        w.path.setAttribute('d', `M${pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(' L')}`);
        if (w.label && at) {
          w.label.setAttribute('x', f1(at[0]));
          w.label.setAttribute('y', f1(at[1]));
          w.label.setAttribute('text-anchor', at[2]);
        }
      });
    }
    return { fig, grid, wires, packet, node, draw, isDrawn: () => drawn };
  }

  // Queries run only while the loop is in view, one after another.
  function runLoop(L) {
    let visible = false;
    let running = false;
    let j = 0;
    const place = (pt) => {
      L.packet.setAttribute('cx', f1(pt.x));
      L.packet.setAttribute('cy', f1(pt.y));
    };
    const hit = (k) => {
      const n = L.node(k);
      n.classList.add('is-hit');
      later(() => n.classList.remove('is-hit'), 650);
    };
    function journey() {
      if (!visible || document.hidden) { running = false; return; }
      if (!L.isDrawn()) L.draw();
      running = true;
      const ids = JOURNEYS[j++ % JOURNEYS.length];
      const pk = L.packet;
      pk.classList.remove('is-fail', 'is-rescued');
      place(L.wires[ids[0]].path.getPointAtLength(0));
      pk.classList.add('is-on');
      hit('entry');
      let k = 0;
      const leg = () => {
        const id = ids[k];
        const w = L.wires[id];
        const len = w.path.getTotalLength();
        const dur = Math.max(480, len * 2.4);
        w.path.classList.add('is-live');
        if (id === 'zero') pk.classList.add('is-fail');
        if (id === 'related' || id === 'newq') {
          pk.classList.remove('is-fail');
          pk.classList.add('is-rescued');
        }
        const t0 = performance.now();
        const step = (now) => {
          const u = clamp01((now - t0) / dur);
          place(w.path.getPointAtLength(easeInOut(u) * len));
          if (u < 1) { requestAnimationFrame(step); return; }
          w.path.classList.remove('is-live');
          hit(w.edge.to);
          k += 1;
          if (k < ids.length) later(leg, 140);
          else later(() => { pk.classList.remove('is-on'); later(journey, 1400); }, 450);
        };
        requestAnimationFrame(step);
      };
      later(leg, 250);
    }
    const kick = () => { if (visible && !running && !document.hidden) journey(); };
    watch(L.fig, (on) => { visible = on; kick(); });
    document.addEventListener('visibilitychange', kick);
  }


  /* 3. Autosuggest --------------------------------------------------------
     Type "lap", open the list, arrow down three times (each highlight copies
     into the box, as the research recommends), press enter, rest, again. */
  function runSuggest(fig) {
    const q = $('.suggest-q', fig);
    const items = $$('.suggest-list li', fig);
    const [down, enter] = $$('.keys kbd', fig);
    if (!q || items.length < 3) return;
    const TYPED = q.textContent;
    const text = (li) => {
      const base = $('span', li).textContent + $('b', li).textContent;
      const scope = $('em', li);
      return scope ? `${base} · ${scope.textContent}` : base;
    };
    const press = (key) => {
      if (!key) return;
      key.classList.add('is-press');
      later(() => key.classList.remove('is-press'), 200);
    };
    const highlight = (k) => items.forEach((li, i) => li.classList.toggle('is-active', i === k));
    const reset = () => {
      q.textContent = '';
      fig.classList.add('is-closed');
      highlight(-1);
    };
    let visible = false;
    let running = false;
    function round() {
      if (!visible || document.hidden) { running = false; return; }
      running = true;
      reset();
      let at = 450;
      [...TYPED].forEach((_, i) => {
        later(() => { q.textContent = TYPED.slice(0, i + 1); }, at);
        at += 170;
      });
      later(() => fig.classList.remove('is-closed'), at);
      at += 1100;
      [0, 1, 2].forEach((k) => {
        later(() => { press(down); highlight(k); q.textContent = text(items[k]); }, at);
        at += 720;
      });
      later(() => press(enter), at);
      at += 260;
      later(() => fig.classList.add('is-closed'), at);
      later(round, at + 2200);
    }
    reset();
    const kick = () => { if (visible && !running && !document.hidden) round(); };
    watch(fig, (on) => { visible = on; kick(); });
    document.addEventListener('visibilitychange', kick);
  }


  /* 4. Query cards ----------------------------------------------------------
     The field starts empty; screen readers get the whole query at once. */
  function prepareCards() {
    $$('.qcard .typed').forEach((typed) => {
      const full = typed.textContent;
      const said = document.createElement('span');
      said.className = 'sr-only';
      said.textContent = full;
      typed.before(said);
      typed.dataset.full = full;
      typed.setAttribute('aria-hidden', 'true');
      typed.textContent = '';
    });
  }
  function typeCard(card) {
    const typed = $('.typed', card);
    if (!typed || !typed.dataset.full) return;
    const full = typed.dataset.full;
    let n = 0;
    card.classList.add('is-typing');
    const tick = () => {
      n += 1;
      typed.textContent = full.slice(0, n);
      if (n < full.length) later(tick, 60);
      else later(() => card.classList.remove('is-typing'), 900);
    };
    later(tick, 450);
  }


  /* 5. The glance ---------------------------------------------------------- */
  function prepareGlance(el) {
    const t = $('.glance-t', el);
    if (t) t.textContent = '0.0';
    el.style.setProperty('--g', '0');
  }
  function runGlance(el) {
    const t = $('.glance-t', el);
    const RUN = 3200;
    const AT = 450;
    const t0 = performance.now();
    const tick = (now) => {
      const u = clamp01((now - t0 - AT) / RUN);
      el.style.setProperty('--g', u.toFixed(4));
      if (t) t.textContent = (u * 12).toFixed(1);
      if (u < 1) requestAnimationFrame(tick);
      else el.style.removeProperty('--g');
    };
    requestAnimationFrame(tick);
  }


  /* Build what is drawn, then follow the reader. --------------------------- */
  const loop = buildLoop();
  const moving = motionOK.matches;
  const glance = $('.glance-meter');
  const suggest = $('.suggest');
  if (moving) {
    prepareCards();
    if (glance) prepareGlance(glance);
    if (loop) runLoop(loop);
    if (suggest) runSuggest(suggest);
  }

  // Nothing reads the layout while the page loads. The essay is long: read
  // early, its whole layout would run inside this script, holding up the page.
  // Once it has loaded, observers report each box as it is laid out (and
  // again whenever it changes size): the loop is wired, the stages measured.
  function observe() {
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', remeasure);
    if (wide.addEventListener) wide.addEventListener('change', remeasure);
    if ('ResizeObserver' in window) {
      new ResizeObserver(remeasure).observe(byId('main'));
      if (loop) new ResizeObserver(loop.draw).observe(loop.grid);
    } else {
      remeasure();
      if (loop) loop.draw();
    }
  }
  if (document.readyState === 'complete') later(observe, 0);
  else window.addEventListener('load', () => later(observe, 0), { once: true });


  /* 6. Play once ------------------------------------------------------------
     Each [data-play] figure plays when enough of it is in view: a third of
     it, or for a tall one, half the window's height. */
  function played(el) {
    if (moving) {
      if (el.classList.contains('qcard')) typeCard(el);
      if (el === glance) runGlance(el);
    }
    el.classList.add('is-played');
  }
  const plays = $$('[data-play]');
  if (canWatch) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        if (e.intersectionRatio < 0.3 && e.intersectionRect.height < window.innerHeight * 0.45) return;
        io.unobserve(e.target);
        played(e.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: [0, 0.15, 0.3, 0.5] });
    plays.forEach((el) => io.observe(el));
  } else {
    plays.forEach(played);
  }
})();

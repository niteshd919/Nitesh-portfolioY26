/* ==========================================================================
   NITESH DIXIT — Built to Finish ("Maker's"). Plain JS, no dependencies.
   The essay is built like the stepper it recommends: seven steps that charge
   a pack as they are read, the shortest first, from 14% (arriving counts as
   the first step) to 100%.

   1. The steps       each [data-step]; its reading time from its words
   2. The charge      per step, the share the reading line has passed over;
                      nothing drains, and it is saved on this device
   3. Position        which step the reading line is in; a jump (a link, a
                      leap) carries the reader without filling what it passes
   4. Instruments     the rail, the one-line header, the strip under every
                      step, the gauges, the tab title
   5. The curve       this page's own charging curve, from the reading times
   6. Render / update
   7. The sheet       the rail, from the bottom of a narrow screen
   8. Charged         the review: what is still open, and the session log
   9. Play once       figures that show what they describe as they arrive
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, scope = document) => scope.querySelector(sel);
  const $$ = (sel, scope = document) => Array.from(scope.querySelectorAll(sel));
  const byId = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, '0');
  const f1 = (n) => n.toFixed(1);
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const pct = (k) => Math.round(k * 100);
  const motionOK = window.matchMedia('(prefers-reduced-motion: no-preference)');
  const TITLE = 'Built to Finish';


  /* 1. The steps ------------------------------------------------------------
     The hero is step one, done on arrival. Every other step's reading time
     comes from the words a reader reads in it (decorative and screen-reader
     text left out), at 230 words a minute. */
  const WPM = 230;
  const WORD = /[\p{L}\p{N}]+(?:[’'.,-][\p{L}\p{N}]+)*/gu;
  function wordsIn(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && n.parentElement.closest('[aria-hidden="true"], .sr-only, script, style')
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT),
    });
    let count = 0;
    while (walker.nextNode()) count += (walker.currentNode.nodeValue.match(WORD) || []).length;
    return count;
  }

  const steps = $$('[data-step]').map((el, i) => ({
    el,
    i,
    id: el.id,
    label: el.dataset.label || '',
    min: i ? Math.max(0.4, wordsIn(el) / WPM) : 0,
    top: 0,
    bottom: 0,
  }));
  const N = steps.length;
  if (N < 2) return;
  const TOTAL = steps.reduce((t, s) => t + s.min, 0);


  /* 2. The charge -----------------------------------------------------------
     Per step, the stretches the reading line has covered (0..1 of the step);
     a step's charge is their sum. Saved on this device for 30 days, in the
     same format the earlier page used, so a returning reader resumes. */
  const STORE = 'nd:built-to-finish';
  const cover = steps.map((s, i) => (i ? [] : [[0, 1]]));
  const fill = steps.map((s, i) => (i ? 0 : 1));
  let storageOK = false;

  function sumCover(list) {
    const f = list.reduce((t, [a, b]) => t + (b - a), 0);
    return f >= 0.985 ? 1 : Math.min(1, f);
  }
  function addCover(i, a, b) {
    if (b - a < 1e-4 || fill[i] >= 1) return false;
    const list = cover[i].concat([[a, b]]).sort((x, y) => x[0] - y[0]);
    const merged = [];
    list.forEach(([x, y]) => {
      const last = merged[merged.length - 1];
      if (last && x <= last[1] + 0.004) last[1] = Math.max(last[1], y);
      else merged.push([x, y]);
    });
    cover[i] = merged;
    const f = sumCover(merged);
    if (f <= fill[i] + 1e-4) return false;
    fill[i] = f;
    return true;
  }

  try {
    const probe = '__nd';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    storageOK = true;
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && saved.v === 1 && Array.isArray(saved.cover) && saved.cover.length === N && Date.now() - saved.at < 30 * 864e5) {
      saved.cover.forEach((list, i) => {
        if (!i || !Array.isArray(list)) return;
        cover[i] = list.filter((iv) => Array.isArray(iv) && iv.length === 2).map(([a, b]) => [clamp01(+a || 0), clamp01(+b || 0)]);
        fill[i] = sumCover(cover[i]);
      });
    }
  } catch (err) { storageOK = false; }

  const chargeOf = () => fill.reduce((t, f) => t + f, 0) / N;
  const etaOf = () => steps.reduce((t, s, i) => t + (1 - fill[i]) * s.min, 0);
  const resumedAt = chargeOf();

  let saveTimer = 0;
  function save() {
    saveTimer = 0;
    if (!storageOK) return;
    try {
      const round = (v) => Math.round(v * 1000) / 1000;
      localStorage.setItem(STORE, JSON.stringify({ v: 1, at: Date.now(), cover: cover.map((list) => list.map(([a, b]) => [round(a), round(b)])) }));
    } catch (err) { /* full or blocked */ }
  }
  const saveSoon = () => { if (!saveTimer) saveTimer = setTimeout(save, 700); };
  window.addEventListener('pagehide', save);


  /* 3. Position -------------------------------------------------------------
     The reading line is the middle of the window. A link within the page, or
     a leap of more than two windows in one frame, is a jump: what it passes
     isn't read, so those steps stay open (skipped) until someone reads them. */
  const sourcesEl = byId('sources');
  const finaleEl = byId('charged');
  let sourcesTop = Infinity;
  let cur = 0;
  let lastRef = null;
  let jumpUntil = 0;
  let backs = 0;
  const dwell = steps.map(() => 0);

  function measure() {
    const sy = window.scrollY;
    steps.forEach((s, i) => {
      const r = s.el.getBoundingClientRect();
      s.top = i ? r.top + sy : 0;
      s.bottom = r.bottom + sy;
    });
    sourcesTop = sourcesEl ? sourcesEl.getBoundingClientRect().top + sy : Infinity;
  }
  function stepAt(ref) {
    if (ref < steps[1].top) return 0;
    for (let i = 1; i < N; i++) if (ref < steps[i].bottom) return i;
    return N;
  }

  const jump = (ms = 450) => { jumpUntil = performance.now() + ms; };
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    const hash = a.getAttribute('href');
    let target = null;
    try { target = hash.length > 1 && document.querySelector(hash); } catch (err) { target = null; }
    if (!target) return;
    jump();
    if (sheetOpen) setSheet(false);
    // Focus follows the step: once the page lands, its heading takes focus,
    // so a keyboard or screen reader carries on from there.
    const step = target.closest('[data-step], #charged');
    const heading = step && step === target && target.querySelector('h1, h2');
    if (heading) {
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      setTimeout(() => heading.focus({ preventScroll: true }), 40);
    }
  }, true);
  window.addEventListener('hashchange', () => jump());
  window.addEventListener('popstate', () => jump());


  /* 4. Instruments -------------------------------------------------------- */
  const rail = byId('bfRail');
  const head = byId('bfHead');
  const headBtn = byId('bfHeadBtn');
  const scrim = byId('bfScrim');
  const railClose = byId('bfRailClose');
  const narrow = window.matchMedia('(max-width: 1024px)');

  const railSteps = rail ? $$('.bf-rstep', rail).map((li) => ({ li, a: $('a', li), state: $('.bf-rstep-state', li) })) : [];
  const railPct = rail && $('.bf-rail-pct b', rail);
  const railEta = rail && $('.bf-rail-eta', rail);
  const railSaved = rail && $('.bf-rail-saved', rail);
  const headCount = head && $('.bf-head-count', head);
  const headName = head && $('.bf-head-name', head);
  const headPct = head && $('.bf-head-pct b', head);

  // The strip under every step: all seven cells, this step marked.
  steps.forEach((s, i) => {
    const strip = $('.bf-strip', s.el);
    if (!strip) return;
    strip.innerHTML = `<span class="bf-cells">${'<i><b></b></i>'.repeat(N)}</span>`
      + `<span class="bf-strip-here${i > N - 3 ? ' is-flip' : ''}" style="--i:${i}"><i></i><b>This step · ${i + 1} of ${N}</b></span>`;
  });
  const cellSets = $$('.bf-cells').map((set) => ({ set, cells: Array.from(set.children) })).filter((c) => c.cells.length === N);

  const gaugePct = $('.bf-live-pct');
  const gaugeStep = $('.bf-live-step');
  const gaugeEta = $('.bf-live-eta');


  /* 5. The curve ------------------------------------------------------------
     Charge against reading time: a dot for each step, the same steps longest
     first as a dashed line, and where the reader is. */
  const W = 1000;
  const H = 420;
  const X0 = 0.075;
  const X1 = 0.965;
  const TOP = 0.1;
  const BOT = 0.9;
  const xAt = (t) => (X0 + (X1 - X0) * (t / TOTAL)) * W;
  const yAt = (k) => (BOT - (BOT - TOP) * k) * H;
  const pathOf = (p) => `M${p.map(([x, y]) => `${f1(x)} ${f1(y)}`).join(' L')}`;
  let C = null;

  function buildCurve() {
    const curve = byId('bfCurve');
    if (!curve) return null;
    const pts = [[xAt(0), yAt(1 / N)]];
    let t = 0;
    steps.forEach((s, i) => {
      if (!i) return;
      t += s.min;
      pts.push([xAt(t), yAt((i + 1) / N)]);
    });
    const ghost = [[xAt(0), yAt(1 / N)]];
    t = 0;
    steps.slice(1).map((s) => s.min).sort((a, b) => b - a).forEach((m, j) => {
      t += m;
      ghost.push([xAt(t), yAt((j + 2) / N)]);
    });

    const d = pathOf(pts);
    $('.curve-line', curve).setAttribute('d', d);
    $('.curve-area', curve).setAttribute('d', `${d} L${f1(pts[N - 1][0])} ${f1(yAt(0))} L${f1(pts[0][0])} ${f1(yAt(0))} Z`);
    $('.curve-ghost', curve).setAttribute('d', pathOf(ghost));

    // Grid: quarters, the 14% a reader arrives with, and minute ticks.
    let lines = '';
    let ys = '';
    [0, 0.25, 0.5, 0.75, 1].forEach((k) => {
      lines += `<line${k ? '' : ' class="is-base"'} x1="${f1(X0 * W - 10)}" x2="${W}" y1="${f1(yAt(k))}" y2="${f1(yAt(k))}" />`;
      ys += `<li style="--y:${f1((yAt(k) / H) * 100)}">${pct(k)}%</li>`;
    });
    lines += `<line class="is-endow" x1="${f1(X0 * W - 10)}" x2="${f1(pts[0][0])}" y1="${f1(yAt(1 / N))}" y2="${f1(yAt(1 / N))}" />`;
    ys += `<li class="is-endow" style="--y:${f1((yAt(1 / N) / H) * 100)}">${pct(1 / N)}%</li>`;
    const every = TOTAL > 12 ? 4 : 2;
    let xs = '';
    const last = Math.floor(TOTAL / every) * every;
    for (let m = 0; m <= TOTAL + 1e-6; m += every) {
      lines += `<line x1="${f1(xAt(m))}" x2="${f1(xAt(m))}" y1="${f1(yAt(0))}" y2="${f1(yAt(0) + 8)}" />`;
      xs += `<li style="--x:${f1((xAt(m) / W) * 100)}">${m}${m === last ? ' min' : ''}</li>`;
    }
    $('.curve-grid', curve).innerHTML = lines;
    $('.curve-axis.is-y', curve).innerHTML = ys;
    $('.curve-axis.is-x', curve).innerHTML = xs;

    const stops = $$('.cstop', curve);
    stops.forEach((li, i) => {
      if (!pts[i]) return;
      li.style.setProperty('--x', f1((pts[i][0] / W) * 100));
      li.style.setProperty('--y', f1((pts[i][1] / H) * 100));
    });
    // The dashed line's label hangs below it, a little past its middle.
    const gl = $('.curve-ghost-label', curve);
    const g = ghost[Math.min(ghost.length - 1, 3)];
    if (gl && g) {
      gl.style.setProperty('--x', f1((g[0] / W) * 100));
      gl.style.setProperty('--y', f1((g[1] / H) * 100));
    }
    const cap = $('.curve-cap', curve);
    if (cap) cap.textContent = `Fig. 01 — The charge · ${N} steps · ${Math.round(TOTAL)} min`;

    return {
      pts,
      stops,
      plot: $('.curve-plot', curve),
      you: $('.curve-you', curve),
      badge: $('.curve-you b', curve),
      youRead: $('.curve-you b span', curve),
      labels: $$('.cstop-no, .cstop-name, .cstop-val, .curve-axis li, .curve-ghost-label', curve),
      foot: $('.curve-foot', curve),
    };
  }

  // The "You" badge goes where it fits: inside the card and clear of the
  // labels and the other steps' dots. Early steps sit close together, so no
  // one spot works at every width. Placed only while the curve is on screen.
  let curveVisible = true;
  let youDirty = true;
  function placeYou() {
    youDirty = false;
    const plot = C.plot.getBoundingClientRect();
    if (!plot.width || !C.badge) return;
    const x = (parseFloat(C.you.style.getPropertyValue('--x')) / 100) * plot.width;
    const y = (parseFloat(C.you.style.getPropertyValue('--y')) / 100) * plot.height;
    const w = C.badge.offsetWidth;
    const h = C.badge.offsetHeight;
    const boxes = C.labels.map((el) => el.getBoundingClientRect()).filter((r) => r.width > 2)
      .map((r) => [r.left - plot.left - 3, r.top - plot.top - 3, r.right - plot.left + 3, r.bottom - plot.top + 3])
      .concat(C.pts.map(([px, py]) => {
        const cx = (px / W) * plot.width;
        const cy = (py / H) * plot.height;
        return [cx - 8, cy - 8, cx + 8, cy + 8];
      }));
    const clear = (l, t) => !boxes.some(([a, b, c, d]) => l < c && l + w > a && t < d && t + h > b);
    const slots = [[-w - 8, -h - 8], [8, -h - 8], [-w / 2, -h - 14], [-w - 14, -h / 2], [14, -h / 2], [-w - 8, 10], [8, 10]];
    const slack = 14; // how far into the card's padding it may sit
    const fits = slots.filter(([dx, dy]) => x + dx >= -slack && x + dx + w <= plot.width + slack && y + dy >= -slack);
    const [dx, dy] = fits.find(([ox, oy]) => clear(x + ox, y + oy)) || fits[0] || slots[0];
    C.badge.style.left = `${Math.round(dx)}px`;
    C.badge.style.top = `${Math.round(dy)}px`;
  }

  // Where a charge sits on this page's curve.
  function onCurve(k) {
    const p = C.pts;
    const j = Math.min(N - 2, Math.max(0, Math.floor(k * N) - 1));
    const k0 = (j + 1) / N;
    const u = clamp01((k - k0) * N);
    const x = p[j][0] + (p[j + 1][0] - p[j][0]) * u;
    const y = k <= 1 / N ? p[0][1] : p[j][1] + (p[j + 1][1] - p[j][1]) * u;
    return [k <= 1 / N ? p[0][0] : x, y];
  }


  /* 6. Render: writes only. Update: on every scroll frame. ------------------ */
  const baseTitle = document.title;
  const STATE_TEXT = { done: 'Completed: ', now: 'Current: ', skipped: 'Skipped: ', todo: 'Not started: ' };
  const shown = { k: -1, sig: '', head: '', title: '', on: null, full: null };

  function stateOf(i) {
    if (fill[i] >= 1) return 'done';
    if (i === cur) return 'now';
    if (i < cur || fill[i] > 0.02) return 'skipped';
    return 'todo';
  }
  function etaText(m) {
    if (m < 0.05) return 'Charged';
    if (m < 1) return 'Under 1 min to full';
    return `${Math.ceil(m)} min to full`;
  }
  const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };

  function render() {
    const k = chargeOf();
    const states = steps.map((s, i) => stateOf(i));
    const sig = `${cur}|${states.join('')}|${fill.map((f) => Math.round(f * 400)).join(',')}`;
    const full = k >= 0.999;

    if (Math.abs(k - shown.k) > 0.0005) {
      shown.k = k;
      const p = String(pct(k));
      if (rail) rail.style.setProperty('--k', k.toFixed(3));
      setText(railPct, p);
      setText(headPct, p);
      setText(gaugePct, p);
      const eta = etaOf();
      setText(railEta, etaText(eta));
      setText(gaugeEta, full ? '0' : String(Math.max(1, Math.ceil(eta))));
      if (C) {
        const [x, y] = onCurve(k);
        C.you.style.setProperty('--x', f1((x / W) * 100));
        C.you.style.setProperty('--y', f1((y / H) * 100));
        setText(C.youRead, p);
        C.stops.forEach((li, i) => li.classList.toggle('is-reached', k >= (i + 1) / N - 0.001));
        if (curveVisible) placeYou();
        else youDirty = true;
      }
      renderFinale(k);
    }

    if (full !== shown.full) {
      shown.full = full;
      if (rail) rail.classList.toggle('is-full', full);
      if (head) head.classList.toggle('is-full', full);
      cellSets.forEach((c) => c.set.classList.toggle('is-full', full));
    }

    if (sig !== shown.sig) {
      shown.sig = sig;
      railSteps.forEach((r, i) => {
        // "Current" is kept apart from the state, so a completed step you
        // scroll back to still reads as the one you are on.
        r.li.className = `bf-rstep is-${states[i]}${i === cur ? ' is-current' : ''}`;
        r.a.style.setProperty('--f', fill[i].toFixed(3));
        if (r.state) r.state.textContent = STATE_TEXT[states[i]];
        if (i === cur) r.a.setAttribute('aria-current', 'step');
        else r.a.removeAttribute('aria-current');
      });
      cellSets.forEach((c) => c.cells.forEach((cell, i) => {
        cell.className = states[i] === 'todo' ? '' : `is-${states[i]}`;
        cell.style.setProperty('--f', fill[i].toFixed(3));
      }));
    }

    const at = Math.min(cur, N - 1);
    const open = states.filter((s) => s !== 'done').length;
    const headText = cur >= N
      ? ['Review', full ? 'Charged' : `${open} step${open === 1 ? '' : 's'} to go`]
      : [`Step <b>${at + 1}</b> of ${N}`, steps[at].label];
    if (headText.join('|') !== shown.head) {
      shown.head = headText.join('|');
      if (headCount) headCount.innerHTML = headText[0];
      setText(headName, headText[1]);
      setText(gaugeStep, String(at + 1));
    }
    const title = cur >= 1 && cur < N ? `Step ${cur + 1} of ${N}: ${steps[cur].label} — ${TITLE}` : baseTitle;
    if (title !== shown.title) { shown.title = title; document.title = title; }
  }

  let frame = 0;
  let savedFlash = 0;
  function update() {
    frame = 0;
    const vh = window.innerHeight;
    const ref = window.scrollY + vh * 0.5;
    if (lastRef === null) lastRef = window.scrollY < 2 && !jumpUntil ? 0 : ref;

    let changed = false;
    let completed = false;
    const leap = Math.abs(ref - lastRef) > vh * 2;
    if (performance.now() >= jumpUntil && !leap) {
      const lo = Math.min(lastRef, ref);
      const hi = Math.max(lastRef, ref);
      for (let i = 1; i < N; i++) {
        const s = steps[i];
        if (s.top >= hi || s.bottom <= lo) continue;
        const h = Math.max(1, s.bottom - s.top);
        const was = fill[i];
        if (addCover(i, clamp01((Math.max(lo, s.top) - s.top) / h), clamp01((Math.min(hi, s.bottom) - s.top) / h))) {
          changed = true;
          if (was < 1 && fill[i] >= 1) completed = true;
        }
      }
    }
    lastRef = ref;

    const next = stepAt(ref);
    if (next !== cur) {
      if (next < cur && next >= 1) backs += 1;
      cur = next;
    }

    // The header shows once the hero has gone, until the sources.
    const on = window.scrollY + 96 > steps[1].top && ref < sourcesTop;
    if (on !== shown.on) {
      shown.on = on;
      if (head) head.classList.toggle('is-on', on);
      if (!on && sheetOpen) setSheet(false);
    }

    render();
    if (changed) saveSoon();
    if (completed && storageOK && railSaved) {
      railSaved.classList.add('is-shown');
      clearTimeout(savedFlash);
      savedFlash = setTimeout(() => railSaved.classList.remove('is-shown'), 1600);
    }
  }
  const request = () => { if (!frame) frame = requestAnimationFrame(update); };

  // Time on each step, counted while the page is in view.
  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (cur >= 1 && cur < N) dwell[cur] += 1;
    if (finaleInView) renderSession();
  }, 1000);


  /* 7. The sheet ------------------------------------------------------------
     On a narrow screen the header opens every step in a sheet from the
     bottom; Escape, the scrim, Close or a step closes it. */
  let sheetOpen = false;
  function setSheet(open) {
    if (!rail || !headBtn) return;
    const next = open && narrow.matches;
    if (next === sheetOpen) return;
    sheetOpen = next;
    rail.classList.toggle('is-open', next);
    if (scrim) scrim.classList.toggle('is-open', next);
    document.documentElement.classList.toggle('is-sheet-open', next);
    headBtn.setAttribute('aria-expanded', String(next));
    rail.inert = narrow.matches && !next;
    if (next) {
      const target = $('a[aria-current]', rail) || $('a', rail);
      setTimeout(() => target && target.focus({ preventScroll: true }), 60);
    } else if (rail.contains(document.activeElement)) {
      headBtn.focus({ preventScroll: true });
    }
  }
  function syncNarrow() {
    if (!rail) return;
    if (!narrow.matches && sheetOpen) setSheet(false);
    rail.inert = narrow.matches && !sheetOpen;
  }
  if (headBtn) headBtn.addEventListener('click', () => setSheet(!sheetOpen));
  if (railClose) railClose.addEventListener('click', () => setSheet(false));
  if (scrim) scrim.addEventListener('click', () => setSheet(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetOpen) setSheet(false); });
  narrow.addEventListener('change', syncNarrow);
  syncNarrow();


  /* 8. Charged: the review ------------------------------------------------- */
  const finaleNum = $('.bf-finale-num');
  const finaleState = $('.bf-finale-state');
  const sessionEl = byId('bfSession');
  const NUMBER = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
  let finaleInView = false;

  function renderFinale(k) {
    if (!finaleEl) return;
    const full = k >= 0.999;
    finaleEl.classList.toggle('is-partial', !full);
    if (finaleState) {
      const open = fill.filter((f) => f < 1).length;
      finaleState.innerHTML = full
        ? '<span>Charged</span><span>Review</span>'
        : `<span>${pct(k)}% charged</span><span>${open} step${open === 1 ? '' : 's'} to go</span>`;
    }
    setText(finaleNum, String(pct(k)));
  }

  function fmtDur(sec) {
    if (sec < 60) return `${sec} s`;
    return `${Math.floor(sec / 60)} min ${pad(sec % 60)} s`;
  }

  function renderSession() {
    if (!sessionEl) return;
    const k = chargeOf();
    const states = steps.map((s, i) => stateOf(i));
    const q = (sel) => $(sel, sessionEl);
    setText(q('.bf-s-charge'), `${pct(k)}%`);
    setText(q('.bf-s-time'), fmtDur(dwell.reduce((t, s) => t + s, 0)));
    setText(q('.bf-s-done'), `${states.filter((s) => s === 'done').length} / ${N}`);
    setText(q('.bf-s-skip'), String(states.filter((s) => s === 'skipped').length));
    setText(q('.bf-s-back'), String(backs));

    const bars = q('.session-steps');
    const most = Math.max(1, ...dwell.slice(1));
    if (bars.children.length !== N - 1) {
      bars.innerHTML = steps.slice(1).map(() => '<li class="sbar"><span class="sbar-track"><i></i></span><span></span></li>').join('');
    }
    Array.from(bars.children).forEach((li, j) => {
      const i = j + 1;
      const sec = dwell[i];
      li.classList.toggle('is-skipped', fill[i] < 1);
      $('i', li).style.setProperty('--h', (sec / most).toFixed(3));
      li.lastElementChild.innerHTML = `${steps[i].label}<b>${Math.floor(sec / 60)}:${pad(sec % 60)}${fill[i] < 1 ? ` · ${pct(fill[i])}%` : ''}</b>`;
    });

    const left = q('.session-left');
    const open = steps.filter((s, i) => i && fill[i] < 1);
    if (left) {
      left.hidden = !open.length;
      if (open.length) {
        left.innerHTML = `${NUMBER[open.length]} step${open.length === 1 ? ' is' : 's are'} still open, kept as skipped and one click away: `
          + open.map((s) => `<a href="#${s.id}">${s.label}</a>`).join(', ') + '.';
      }
    }
  }

  // Rule 4 promises a saved charge; say what is true where storage is off.
  if (!storageOK) {
    const r4 = $('.apply:nth-child(4) p');
    if (r4) r4.textContent = 'Scrolling back never drained the charge, and every step stays a link, so nothing you read is lost while the page is open.';
  }

  const resetBtn = byId('bfReset');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      steps.forEach((s, i) => {
        if (!i) return;
        cover[i] = [];
        fill[i] = 0;
        dwell[i] = 0;
      });
      backs = 0;
      try { localStorage.removeItem(STORE); } catch (err) { /* blocked */ }
      jump(600);
      lastRef = null;
      window.scrollTo(0, 0);
      cur = 0;
      render();
      renderSession();
      const h1 = $('h1');
      if (h1) {
        if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
        h1.focus({ preventScroll: true });
      }
    });
  }


  /* Build what is drawn, then follow the reader. --------------------------- */
  C = buildCurve();

  // A return visit resumes: say where the charge was left.
  if (C && C.foot && resumedAt > 1 / N + 0.01 && resumedAt < 0.999) {
    const firstOpen = steps.find((s, i) => i && fill[i] < 1);
    const note = document.createElement('p');
    note.className = 'curve-resume';
    note.innerHTML = `<span>Resumed</span>Your charge was saved at ${pct(resumedAt)}%.`
      + (firstOpen ? ` <a href="#${firstOpen.id}">Continue at ${firstOpen.label}</a>` : '');
    C.foot.prepend(note);
  }

  measure();
  update();
  window.addEventListener('scroll', request, { passive: true });
  const remeasure = () => {
    measure();
    request();
    if (C) { if (curveVisible) placeYou(); else youDirty = true; }
  };
  if (C && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      curveVisible = entry.isIntersecting;
      if (curveVisible && youDirty) placeYou();
    }).observe(C.plot);
  }
  window.addEventListener('resize', remeasure);
  window.addEventListener('load', remeasure);
  if (document.fonts) document.fonts.ready.then(remeasure);
  if ('ResizeObserver' in window) new ResizeObserver(remeasure).observe(byId('main'));
  if (finaleEl && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      finaleInView = entry.isIntersecting;
      if (finaleInView) renderSession();
    }).observe(finaleEl);
  } else {
    finaleInView = true;
  }


  /* 9. Play once ------------------------------------------------------------
     Each [data-play] figure plays when it comes into view (the CSS holds it
     at its start until then, only when motion is welcome). The four bars'
     question counter runs here, from 01 to 10, as the bars charge. */
  function played(el) {
    el.classList.add('is-played');
    const q = el.classList.contains('four') && $('.four-q', el);
    if (!q || !motionOK.matches) return;
    const RUN = 2800;
    const AT = 350;
    const t0 = performance.now();
    q.textContent = '01';
    const tick = (now) => {
      const u = clamp01((now - t0 - AT) / RUN);
      q.textContent = pad(1 + Math.round(u * 9));
      if (u < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  const plays = $$('[data-play]');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        played(e.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.3 });
    plays.forEach((el) => io.observe(el));
  } else {
    plays.forEach(played);
  }
})();

/* ==========================================================================
   NITESH DIXIT — site behaviour ("Maker's"). Plain JS, no dependencies.
   Shared by the homepage and the case studies.

   1. Housekeeping   clear what the old pages' transition leaves behind
   2. Clock          Bengaluru time in the header and footer, every minute
   3. Photo viewer   <dialog>: open, previous / next, ← →, Esc, focus return;
                     window.SiteViewer.open() for pictures listed by script
   4. Ink            rest the pen (the cursor) and ink leaks from its tip
   5. Tear           open a cover: a strip rips across it, a note on the red
   6. Video          a data-video button plays its film in a <dialog>
   7. Menu           on phones, the header's links on a full-page contents sheet
   ========================================================================== */
(function () {
  'use strict';

  /* 1. Housekeeping ---------------------------------------------------------
     transition.js on the older case-study pages hands the next page a label
     and a "skip the preloader" flag. This page has neither, so drop them;
     otherwise the next of those pages would say "Returning to the index". */
  try {
    sessionStorage.removeItem('nd:pt');
    sessionStorage.removeItem('skipPreloader');
  } catch (err) { /* storage blocked */ }


  /* 2. Clock --------------------------------------------------------------- */
  const clocks = document.querySelectorAll('[data-clock]');
  if (clocks.length && window.Intl) {
    const ist = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
    let timer = 0;
    const tick = () => {
      const now = new Date();
      const p = {};
      ist.formatToParts(now).forEach((part) => { p[part.type] = part.value; });
      const h = Number(p.hour) % 24;
      const text = `${h % 12 || 12}:${p.minute} ${h < 12 ? 'am' : 'pm'}`; // "7:44 pm"
      const stamp = `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}+05:30`;
      document.querySelectorAll('[data-clock]').forEach((el) => { // the menu's clock too
        el.textContent = text;
        el.setAttribute('datetime', stamp);
      });
      clearTimeout(timer);
      timer = setTimeout(tick, 60000 - (now.getTime() % 60000) + 50); // on the minute
    };
    tick();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  }


  /* 3. Photo viewer ---------------------------------------------------------
     Any button marked data-view opens its picture in the page's
     <dialog data-viewer>. Buttons inside one [data-view-group] browse
     together with previous / next and ← →. Each button carries:
       data-view-meta      the label line, e.g. "Frame 01 · First light"
       data-view-caption   the line under the picture (optional)
       data-view-src, data-view-srcset, data-view-w, data-view-h
                           a bigger file than the one shown (optional;
                           otherwise the button's own <img> is used)
     Script can open it too, with pictures it lists itself:
       window.SiteViewer.open(list, index, { opener, onClose })
       list     [{ src, srcset, alt, w, h, meta, caption }]
       opener   the element focus returns to when it closes
       onClose  called with the index on show as it closes */
  const viewer = document.querySelector('[data-viewer]');

  if (viewer && typeof viewer.showModal === 'function') {
    const root = document.documentElement;
    const meta = viewer.querySelector('[data-viewer-meta]');
    const img = viewer.querySelector('[data-viewer-img]');
    const caption = viewer.querySelector('[data-viewer-caption]');
    const nav = viewer.querySelector('[data-viewer-nav]');
    let items = [];
    let index = 0;
    let opener = null;
    let onClose = null;

    const fromButton = (btn) => {
      const pic = btn.querySelector('img');
      return {
        src: btn.dataset.viewSrc || pic.getAttribute('src'),
        srcset: btn.dataset.viewSrcset || pic.getAttribute('srcset') || '',
        alt: pic.getAttribute('alt') || '',
        w: Number(btn.dataset.viewW || pic.getAttribute('width')) || 0,
        h: Number(btn.dataset.viewH || pic.getAttribute('height')) || 0,
        meta: btn.dataset.viewMeta || '',
        caption: btn.dataset.viewCaption || '',
        el: btn,
      };
    };

    // Warm the cache for the neighbours, so previous / next swap instantly.
    const preload = (i) => {
      const item = items[(i + items.length) % items.length];
      const pre = new Image();
      pre.sizes = img.sizes;
      pre.srcset = item.srcset || '';
      pre.src = item.src;
    };

    const show = (i) => {
      index = (i + items.length) % items.length;
      const item = items[index];
      meta.textContent = items.length > 1 ? `${item.meta} · ${index + 1} of ${items.length}` : item.meta;
      caption.textContent = item.caption || '';
      caption.hidden = !item.caption;
      if (item.w && item.h) {
        img.width = item.w;
        img.height = item.h;
        viewer.style.setProperty('--ar', (item.w / item.h).toFixed(4));
      }
      img.alt = item.alt || '';
      img.srcset = item.srcset || '';
      img.src = item.src;
      if (items.length > 1) {
        preload(index + 1);
        preload(index - 1);
      }
    };

    const open = (list, i, opts = {}) => {
      if (!list || !list.length || viewer.open) return;
      items = list;
      opener = opts.opener || null;
      onClose = opts.onClose || null;
      if (nav) nav.hidden = items.length < 2;
      show(i || 0);
      root.classList.add('is-viewing');
      viewer.showModal();
    };

    document.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('[data-view]');
      if (!btn || viewer.contains(btn)) return;
      const group = btn.closest('[data-view-group]');
      const buttons = group ? Array.from(group.querySelectorAll('[data-view]')) : [btn];
      open(buttons.map(fromButton), buttons.indexOf(btn));
    });
    viewer.querySelector('[data-viewer-close]').addEventListener('click', () => viewer.close());
    viewer.querySelector('[data-viewer-prev]').addEventListener('click', () => show(index - 1));
    viewer.querySelector('[data-viewer-next]').addEventListener('click', () => show(index + 1));

    viewer.addEventListener('keydown', (e) => {
      if (items.length < 2) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
    });
    // A click on the dark scrim (not on the picture or a button) closes it too.
    viewer.addEventListener('click', (e) => { if (e.target === viewer) viewer.close(); });

    // Esc and every other way out end here: unlock the page, tell whoever
    // opened it where we got to, and hand focus back: to the opener, or to
    // the picture now on show.
    viewer.addEventListener('close', () => {
      root.classList.remove('is-viewing');
      const done = onClose;
      const back = opener || (items[index] && items[index].el);
      opener = null;
      onClose = null;
      if (done) done(index);
      if (back) back.focus(back === (items[index] && items[index].el) ? undefined : { preventScroll: true });
    });

    window.SiteViewer = { open, isOpen: () => viewer.open };
  }

  /* 4. Ink -------------------------------------------------------------------
     Rest the pen (the cursor) in one place for 0.3 s and ink starts to leak
     from its tip: a drop gathers, then soaks out into the paper, fast at first
     and slower as it spreads. Its edge runs through a fixed field of "paper
     fibre" noise, so it creeps out ragged and uneven rather than just growing.
     Move, scroll, click or leave the window and the pen lifts: the stain stays
     a moment, then dries away. Only where the pen cursor shows (a mouse or
     stylus, no high-contrast mode), with motion welcome, and not while the
     photo viewer is open. Styles: the end of site.css. */
  const penShows = matchMedia('(any-pointer: fine) and (forced-colors: none) and (prefers-contrast: no-preference)');
  const motionOK = matchMedia('(prefers-reduced-motion: no-preference)');

  if (penShows.media !== 'not all') {
    const root = document.documentElement;
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const REST = 300;   // ms the pen must stay before the ink starts
    const SLOP = 4;     // px the hand may drift and still be resting
    const GONE = 2400;  // ms from lifting to gone: a 0.7 s pause, a 1.6 s fade (site.css)
    const BOX = 56;     // half the stain's box: the widest layer and its ragged edge
    // Black at the centre, white from about 26px out: where it's dark, the
    // noise that bends the stain's edge is blended to neutral, so it doesn't
    // move the whole stain off the tip. (Displacement mixes towards 0.5 there.)
    const CALM = 'data:image/svg+xml,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${BOX * 2}" height="${BOX * 2}"><defs><radialGradient id="c">`
      + '<stop offset=".14" stop-color="#000"/><stop offset=".46" stop-color="#fff"/></radialGradient></defs>'
      + `<rect width="${BOX * 2}" height="${BOX * 2}" fill="url(#c)"/></svg>`);
    // How far (px) each layer soaks out, how fast (ms), and when it starts.
    // Each follows r = R · sqrt(1 − e^(−t/τ)): ink wicking into paper slows
    // as it spreads, and stops when the paper around it can take no more.
    const LAYERS = [
      { cls: 'ink-halo', R: 40, tau: 2600, delay: 220 },
      { cls: 'ink-pool', R: 29, tau: 1700, delay: 60 },
      { cls: 'ink-drop', R: 5, tau: 240, delay: 0 },
    ];

    let layer = null;
    let paper = null;
    let wet = null;    // the stain still spreading under the pen
    let at = null;     // where the pen rests, in the window
    let timer = 0;
    let follow = 0;
    let seq = 0;
    const stains = new Set();

    const active = () => penShows.matches && motionOK.matches;

    const placePaper = () => {
      follow = 0;
      if (paper) paper.style.transform = `translate(${-scrollX}px, ${-scrollY}px)`;
    };

    const ensureLayer = () => {
      if (layer) return;
      layer = document.createElement('div');
      layer.className = 'ink-layer';
      layer.setAttribute('aria-hidden', 'true');
      paper = document.createElement('div');
      paper.className = 'ink-paper';
      layer.append(paper);
      document.body.append(layer);
      placePaper();
    };

    const grow = () => {
      if (!wet) return;
      const t = performance.now() - wet.t0;
      let spreading = false;
      LAYERS.forEach((l, i) => {
        const k = Math.sqrt(1 - Math.exp(-Math.max(0, t - l.delay) / l.tau));
        if (k < 0.997) spreading = true;
        // Redraw only once a ring has moved a quarter pixel: as the spread
        // slows, most frames then cost nothing.
        const r = l.R * k;
        if (Math.abs(r - wet.drawn[i]) < 0.25 && k < 0.997) return;
        wet.drawn[i] = r;
        wet.rings[i].setAttribute('r', r.toFixed(2));
      });
      wet.raf = spreading ? requestAnimationFrame(grow) : 0;
    };

    const leak = () => {
      timer = 0;
      if (!at || wet || !active() || document.hidden || root.classList.contains('is-viewing')) return;
      ensureLayer();
      const id = `ink-${++seq}`;
      const seed = Math.floor(Math.random() * 997);
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'ink-stain');
      svg.setAttribute('width', BOX * 2);
      svg.setAttribute('height', BOX * 2);
      svg.setAttribute('viewBox', `${-BOX} ${-BOX} ${BOX * 2} ${BOX * 2}`);
      svg.style.left = `${at.x + scrollX - BOX}px`;
      svg.style.top = `${at.y + scrollY - BOX}px`;
      // Broad noise bends the outline as it advances; fine noise frays it
      // along the fibres; a touch of blur softens the very edge. The broad
      // noise is calmed to nothing at the centre (CALM), so the drop always
      // forms at the tip and only the spreading edge wanders.
      svg.innerHTML = `<defs><filter id="${id}" filterUnits="userSpaceOnUse" x="${-BOX}" y="${-BOX}" width="${BOX * 2}" height="${BOX * 2}" color-interpolation-filters="sRGB">`
        + `<feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="3" seed="${seed}" result="noise"/>`
        + '<feColorMatrix in="noise" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 0 1" result="wild"/>'
        + `<feImage href="${CALM}" x="${-BOX}" y="${-BOX}" width="${BOX * 2}" height="${BOX * 2}" preserveAspectRatio="none" result="calm"/>`
        + '<feComposite in="wild" in2="calm" operator="arithmetic" k1="1" k2="0" k3="-0.5" k4="0.5" result="flow"/>'
        + '<feDisplacementMap in="SourceGraphic" in2="flow" scale="20" xChannelSelector="R" yChannelSelector="G" result="spread"/>'
        + `<feTurbulence type="fractalNoise" baseFrequency=".32" numOctaves="2" seed="${seed + 7}" result="grain"/>`
        + '<feColorMatrix in="grain" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 0 1" result="fibre"/>'
        + '<feDisplacementMap in="spread" in2="fibre" scale="4.2" xChannelSelector="R" yChannelSelector="G" result="frayed"/>'
        + '<feGaussianBlur in="frayed" stdDeviation=".35"/>'
        + `</filter></defs><g filter="url(#${id})">${LAYERS.map((l) => `<circle class="${l.cls}" r="0"/>`).join('')}</g>`;
      paper.append(svg);
      stains.add(svg);
      wet = { svg, rings: Array.from(svg.querySelectorAll('circle')), drawn: LAYERS.map(() => -1), t0: performance.now(), raf: 0 };
      grow();
    };

    // The pen lifts: the stain stops spreading, stays a moment, then dries.
    const lift = () => {
      clearTimeout(timer);
      timer = 0;
      if (!wet) return;
      const { svg, raf } = wet;
      wet = null;
      if (raf) cancelAnimationFrame(raf);
      svg.classList.add('is-drying');
      setTimeout(() => {
        svg.remove();
        stains.delete(svg);
        if (!stains.size && layer && !wet) {
          layer.remove();
          layer = null;
          paper = null;
        }
      }, GONE);
    };

    const resting = (x, y) => {
      at = { x, y };
      clearTimeout(timer);
      timer = active() ? setTimeout(leak, REST) : 0;
    };

    const blocked = (el) => Boolean(el && el.closest && el.closest('.day-handle, input, textarea, select, [contenteditable], dialog'));

    document.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (at && Math.hypot(e.clientX - at.x, e.clientY - at.y) <= SLOP) return; // still resting
      lift();
      if (e.buttons || blocked(e.target)) { at = null; return; }
      resting(e.clientX, e.clientY);
    }, { passive: true });
    document.addEventListener('pointerdown', () => { lift(); at = null; }, { passive: true });
    // Scrolling moves the paper under a still pen: lift, and rest again where
    // it now stands.
    addEventListener('scroll', () => {
      if (paper && !follow) follow = requestAnimationFrame(placePaper);
      if (!at) return;
      lift();
      resting(at.x, at.y);
    }, { passive: true });
    root.addEventListener('mouseleave', () => { lift(); at = null; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) lift(); });
    [penShows, motionOK].forEach((mq) => mq.addEventListener('change', () => { lift(); at = null; }));
  }

  /* 5. Tear ------------------------------------------------------------------
     Open a cover (a project's print, a page of the notebook) and it tears
     first: a strip is ripped across it from one edge and pulled back over
     itself, and the accent red shows through the gap, the way red paper shows
     through a torn sheet. The torn edges are ragged, with the white core of
     the paper along them, and the strip curls back plain side up, a little
     off the page. On the red is a one-line note, uncovered as the strip comes
     away; the cover stays torn a moment so it can be read, then the page
     opens (1.3 s; 0.6 s if there's no note). The notes are in
     assets/tear-messages.json: in one visit (this tab's session) each shows
     once before any comes round again. The "See how it came together" link
     beside a print tears that print too. A new tab or window, reduced
     motion, high contrast, or a cover mostly off screen: the link just opens.
     Styles: the end of site.css. */
  {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const TEAR = 600;   // ms from the first pull to the strip coming away
    const HOLD = 700;   // ms the torn cover then stays, so its note can be read
    const STEP = 3;     // px between the points of a torn edge
    const K_END = 0.45; // how short the curled strip looks at the end (1 = flat)
    const NOTES = 'assets/tear-messages.json';
    const SEEN = 'nd:tear-seen'; // ids of the notes shown in this visit, in order
    const plain = matchMedia('(forced-colors: active), (prefers-contrast: more)');
    let busy = null;    // the tear under way: { cover, svg, raf, timer }
    let seq = 0;

    const rand = (lo, hi) => lo + Math.random() * (hi - lo);
    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
    // A grip, then the rip: slow for the first fifth, then fast, easing out.
    const pull = (t) => (t < 0.18 ? 0.06 * (t / 0.18) ** 2 : 0.06 + 0.94 * easeOutCubic((t - 0.18) / 0.82));

    // The notes, fetched once the page has loaded and gone quiet. Each needs
    // an id and some text.
    let notes = null;
    let loading = null;
    const loadNotes = () => loading || (loading = fetch(NOTES)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = d && Array.isArray(d.tearMessages) ? d.tearMessages : [];
        notes = list.filter((m) => m && m.id != null && typeof m.text === 'string' && m.text.trim());
        return notes;
      })
      .catch(() => (notes = [])));
    if (document.querySelector('a.print, .entry')) {
      const idle = () => (window.requestIdleCallback ? requestIdleCallback(loadNotes, { timeout: 3000 }) : setTimeout(loadNotes, 1500));
      if (document.readyState === 'complete') idle();
      else addEventListener('load', idle, { once: true });
    }

    // The next note: one not yet shown in this visit, at random. Once all
    // have been shown, round again, but not starting with the last one.
    const nextNote = () => {
      if (!notes || !notes.length) return '';
      let seen = [];
      try { seen = JSON.parse(sessionStorage.getItem(SEEN)) || []; } catch (err) { /* storage blocked */ }
      if (!Array.isArray(seen)) seen = [];
      let fresh = notes.filter((m) => !seen.includes(m.id));
      if (!fresh.length) {
        const last = seen[seen.length - 1];
        seen = [];
        fresh = notes.length > 1 ? notes.filter((m) => m.id !== last) : notes;
      }
      const note = fresh[Math.floor(Math.random() * fresh.length)];
      seen.push(note.id);
      try { sessionStorage.setItem(SEEN, JSON.stringify(seen)); } catch (err) { /* storage blocked */ }
      return note.text.trim();
    };

    // Which cover a link opens: the print itself, the page of the notebook
    // its title is on, or the print beside it that goes to the same place.
    const coverOf = (a) => {
      if (a.matches('a.print')) return a;
      const page = a.closest('.entry');
      if (page) return page;
      const box = a.closest('.project, .next-card');
      const print = box && box.querySelector('a.print');
      return print && print.href === a.href ? print : null;
    };

    const inView = (el) => {
      const r = el.getBoundingClientRect();
      const seen = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
      return seen >= Math.min(r.height, innerHeight) * 0.4;
    };

    // The strip, drawn as if pulled to the left (mirrored when it goes right):
    // two ragged edges run from the cover's right edge across it, wandering
    // and narrowing a little, as tears do. Just inside each runs a frayed
    // second edge; between the two shows the white core of the paper.
    const strip = (W, H) => {
      const cy = H * rand(0.44, 0.56);
      const slope = rand(-0.06, 0.06);
      const half = H * rand(0.2, 0.25);
      const waves = () => {
        const a = H * rand(0.015, 0.03), l = W * rand(0.12, 0.22), p = rand(0, 6.3);
        const b = rand(1.5, 3), m = rand(14, 26), q = rand(0, 6.3);
        return (x) => a * Math.sin(x / l + p) + b * Math.sin(x / m + q);
      };
      const nick = () => rand(-1.2, 1.2) + (Math.random() < 0.08 ? rand(-3, 3) : 0);
      const fray = () => rand(1.4, 3.6) + (Math.random() < 0.12 ? rand(2, 5) : 0);
      const wt = waves();
      const wb = waves();
      const top = [], bottom = [], topIn = [], bottomIn = [];
      for (let x = W; x > -W * 0.2; x -= STEP) {
        const c = cy + slope * (W - x);
        const h = half * (1 - 0.25 * (W - x) / W);
        const yt = c - h + wt(x) + nick();
        const yb = c + h + wb(x) + nick();
        top.push([x, yt]);
        bottom.push([x, yb]);
        topIn.push([x, yt + fray()]);
        bottomIn.push([x, yb - fray()]);
      }
      return { cy, slope, half, outer: top.concat(bottom.reverse()), inner: topIn.concat(bottomIn.reverse()) };
    };

    // The gap is the part of the strip past the fold line; the strip itself
    // is that same shape folded back over the line, shortened by k as it
    // lifts off the page.
    const side = (P, n) => (p) => (p[0] - P[0]) * n[0] + (p[1] - P[1]) * n[1];
    const clip = (poly, s) => {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const sa = s(a);
        const sb = s(b);
        if (sa >= 0) out.push(a);
        if ((sa >= 0) !== (sb >= 0)) {
          const t = sa / (sa - sb);
          out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      return out;
    };
    const fold = (poly, s, n, k) => poly.map((p) => {
      const d = (1 + k) * s(p);
      return [p[0] - d * n[0], p[1] - d * n[1]];
    });
    const path = (poly) => (poly.length > 2 ? `M${poly.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z` : '');
    const line = (g, a, b) => {
      g.setAttribute('x1', a[0].toFixed(1));
      g.setAttribute('y1', a[1].toFixed(1));
      g.setAttribute('x2', b[0].toFixed(1));
      g.setAttribute('y2', b[1].toFixed(1));
    };

    const tear = (cover, href) => {
      const W = cover.offsetWidth;
      const H = cover.offsetHeight;
      // Pull towards the side with more room, so the strip stays in sight.
      const r = cover.getBoundingClientRect();
      const toLeft = r.left >= innerWidth - r.right;
      const xEnd = W * 0.05; // the gap, once open, runs almost the whole width
      const lean = rand(-0.1, 0.1); // radians the fold line leans
      const { cy, slope, half, outer, inner } = strip(W, H);

      const id = `tear-${++seq}`;
      const flip = toLeft ? '' : ` transform="matrix(-1 0 0 1 ${W} 0)"`;
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'tear');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      // The note reads the right way round, so it sits outside the mirrored
      // groups, between the red and what lies over it; the gap's shape clips it.
      svg.innerHTML = '<defs>'
        + `<linearGradient id="${id}-s" gradientUnits="userSpaceOnUse"><stop class="tear-dark" offset="0" stop-opacity=".4"/><stop class="tear-dark" offset="1" stop-opacity="0"/></linearGradient>`
        + `<linearGradient id="${id}-c" gradientUnits="userSpaceOnUse"><stop class="tear-dark" offset="0" stop-opacity=".24"/><stop class="tear-dark" offset=".3" stop-opacity=".04"/><stop class="tear-dark" offset=".7" stop-opacity="0"/><stop class="tear-dark" offset="1" stop-opacity=".08"/></linearGradient>`
        + `<filter id="${id}-b" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>`
        + `<clipPath id="${id}-g"><path${flip}/></clipPath>`
        + `</defs><g${flip}>`
        + '<path class="tear-core"/><path class="tear-gap"/>'           // the gap: white core, then the red
        + `</g><text class="tear-note" clip-path="url(#${id}-g)" text-anchor="middle" dominant-baseline="central"></text><g${flip}>`
        + `<path fill="url(#${id}-s)"/>`                                  // the curl's shadow on the red
        + `<path class="tear-shadow" filter="url(#${id}-b)"/>`           // the strip's shadow on the cover
        + '<path class="tear-core"/><path class="tear-back"/>'           // the strip, plain side up
        + `<path fill="url(#${id}-c)"/></g>`;                             // the light across its curl
      const [hole, core, gap, shade, shadow, edge, back, curl] = svg.querySelectorAll('path');
      const [gs, gc] = svg.querySelectorAll('linearGradient');
      const note = svg.querySelector('text');

      const draw = (t) => {
        const e = pull(t);
        const xf = W - (W - xEnd) * e;
        const k = 0.9 - (0.9 - K_END) * e;
        const a = lean + 0.08 * e;
        const n = [Math.cos(a), -Math.sin(a)];
        const P = [xf, cy];
        const s = side(P, n);
        const gapOuter = clip(outer, s);
        const gapInner = clip(inner, s);
        const flapOuter = fold(gapOuter, s, n, k);
        const flapInner = fold(gapInner, s, n, k);
        const lift = 3 + 7 * e;
        const gapIn = path(gapInner);
        const flapOut = path(flapOuter);
        const flapIn = path(flapInner);
        core.setAttribute('d', path(gapOuter));
        gap.setAttribute('d', gapIn);
        hole.setAttribute('d', gapIn);
        shade.setAttribute('d', gapIn);
        shadow.setAttribute('d', flapOut);
        shadow.setAttribute('transform', `translate(${(-0.4 * lift).toFixed(1)} ${lift.toFixed(1)})`);
        edge.setAttribute('d', flapOut);
        back.setAttribute('d', flapIn);
        curl.setAttribute('d', flapIn);
        line(gs, P, [P[0] + n[0] * 26, P[1] + n[1] * 26]);
        const len = Math.max(8, k * (W - xf));
        line(gc, P, [P[0] - n[0] * len, P[1] - n[1] * len]);
      };

      // The note: centred in the open gap, along its slant, as large as fits
      // on one line (42px at most, a little under half the gap's height).
      const write = (text) => {
        if (!text) return;
        const mid = (xEnd + W) / 2;
        const tall = 2 * half * (1 - 0.25 * (W - mid) / W);
        const room = (W - xEnd) * 0.86;
        const x = toLeft ? mid : W - mid;
        const y = cy + slope * (W - mid);
        const deg = (Math.atan(-slope) * 180) / Math.PI * (toLeft ? 1 : -1);
        let size = Math.min(42, tall * 0.42);
        note.textContent = text;
        note.style.fontSize = `${size}px`;
        const wide = note.getComputedTextLength();
        if (wide > room) size *= room / wide;
        note.style.fontSize = `${size.toFixed(1)}px`;
        note.setAttribute('x', x.toFixed(1));
        note.setAttribute('y', y.toFixed(1));
        note.setAttribute('transform', `rotate(${deg.toFixed(2)} ${x.toFixed(1)} ${y.toFixed(1)})`);
      };

      // Start fetching the page now; it opens once the tear is done.
      const hint = document.createElement('link');
      hint.rel = 'prefetch';
      hint.href = href;
      document.head.append(hint);

      draw(0);
      cover.append(svg);
      cover.classList.add('is-tearing');
      busy = { cover, svg, raf: 0, timer: 0 };
      const mine = busy;
      if (notes) write(nextNote());
      else loadNotes().then(() => { if (busy === mine) write(nextNote()); }); // not here yet: it shows when it comes
      let t0 = 0;
      const frame = (now) => {
        if (busy !== mine) return;
        if (!t0) t0 = now;
        const t = Math.min(1, (now - t0) / TEAR);
        draw(t);
        if (t < 1) mine.raf = requestAnimationFrame(frame);
        else mine.timer = setTimeout(() => location.assign(href), note.textContent ? HOLD : 0);
      };
      mine.raf = requestAnimationFrame(frame);
    };

    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.origin !== location.origin) return;
      const cover = coverOf(a);
      if (!cover) return;
      if (busy) { e.preventDefault(); return; } // one tear at a time: a page is already on its way
      if (!motionOK.matches || plain.matches || !inView(cover)) return;
      e.preventDefault();
      tear(cover, a.href);
    });

    // Back to this page from the next one, restored as it was left: mend it.
    addEventListener('pageshow', (e) => {
      if (!e.persisted || !busy) return;
      cancelAnimationFrame(busy.raf);
      clearTimeout(busy.timer);
      busy.svg.remove();
      busy.cover.classList.remove('is-tearing');
      busy = null;
    });
  }

  /* 6. Video -----------------------------------------------------------------
     A button marked data-video plays its film in the page's
     <dialog data-video-viewer>. The player (Vimeo, without tracking) loads
     only then, and is taken out again on close, which stops it. Each button
     carries data-video (the player's address) and data-video-meta (the label
     line). Esc, the × or a click on the dark closes it; focus goes back to
     the button. Styles: site.css, part 6. */
  {
    const box = document.querySelector('[data-video-viewer]');
    if (box && typeof box.showModal === 'function') {
      const root = document.documentElement;
      const frame = box.querySelector('[data-video-frame]');
      const meta = box.querySelector('[data-video-meta]');
      let opener = null;

      document.addEventListener('click', (e) => {
        const btn = e.target.closest && e.target.closest('[data-video]');
        if (!btn || box.open) return;
        const url = new URL(btn.dataset.video);
        url.searchParams.set('autoplay', '1');
        url.searchParams.set('dnt', '1');
        // No title, byline or avatar over the film: the card already says what it is.
        for (const k of ['title', 'byline', 'portrait']) url.searchParams.set(k, '0');
        const player = document.createElement('iframe');
        player.src = url.href;
        player.title = btn.dataset.videoMeta || 'Video';
        player.allow = 'autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share';
        player.allowFullscreen = true;
        player.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.replaceChildren(player);
        meta.textContent = btn.dataset.videoMeta || '';
        opener = btn;
        root.classList.add('is-viewing');
        box.showModal();
      });
      box.querySelector('[data-video-close]').addEventListener('click', () => box.close());
      box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
      box.addEventListener('close', () => {
        frame.replaceChildren();
        root.classList.remove('is-viewing');
        if (opener) opener.focus();
        opener = null;
      });
    }
  }

  /* 7. Menu ------------------------------------------------------------------
     On phones the header's "Menu" button opens a full-page <dialog>, a
     contents page built here from the header's own links (so each page keeps
     its addresses), a line about each (NOTES), and the email, socials and
     clock from the page. The page you're on gets circled: the nav's
     data-here on a case study or an essay; on the homepage, the section
     you've scrolled to. Close or Esc fades it out and gives focus back to the
     button; a link closes it at once and goes. Styles: site.css, part 12. */
  {
    const toggle = document.querySelector('[data-menu-open]');
    const header = toggle && toggle.closest('.site-header');
    const sources = header ? [...header.querySelectorAll('.nav-list a')] : [];
    if (sources.length && typeof HTMLDialogElement === 'function') {
      const NOTES = {
        work: 'Projects I’d talk your ear off about',
        notebook: 'Where I think out loud',
        about: 'Who’s holding the pen',
        contact: 'Half-formed ideas welcome',
      };
      // On the homepage: which link each section belongs to, in page order.
      const SECTIONS = [['work', 'work'], ['notebook', 'notebook'], ['about', 'about'], ['away', 'about'], ['contact', 'contact']];
      const RING = '<svg class="menu-ring" viewBox="0 0 38 28" aria-hidden="true" focusable="false"><path pathLength="1" d="M27 4.5C20 1 6 2.5 3.2 11C1 18.5 9.5 25.5 20 24.6C30.5 23.7 36.6 16.8 34.2 9.6C32.6 5 26.8 2.4 21 2.9"/></svg>';
      const root = document.documentElement;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
      const phone = window.matchMedia('(max-width: 760px)');

      const menu = document.createElement('dialog');
      menu.className = 'menu grain';
      menu.id = 'site-menu';
      menu.setAttribute('aria-label', 'Menu');
      menu.innerHTML =
        '<div class="container menu-sheet">' +
          '<div class="menu-top">' +
            '<button type="button" class="menu-toggle menu-close" data-menu-close>Close<svg class="menu-icon" viewBox="0 0 26 14" aria-hidden="true" focusable="false"><path pathLength="1" d="M7.5 1.2C11.5 4.8 15 8.4 18.8 12.6"/><path pathLength="1" d="M18.6 1.4C14.8 5 11.4 8.8 7.2 12.8"/></svg></button>' +
          '</div>' +
          '<p class="label menu-kicker">Contents</p>' +
          '<nav aria-label="Main"><ol class="menu-list"></ol></nav>' +
          '<div class="menu-foot"></div>' +
        '</div>';
      const closer = menu.querySelector('[data-menu-close]');
      menu.querySelector('.menu-top').prepend(header.querySelector('.logo').cloneNode(true));

      const list = menu.querySelector('.menu-list');
      const links = sources.map((src, i) => {
        const key = (src.getAttribute('href').split('#')[1] || '').toLowerCase();
        const li = document.createElement('li');
        li.style.setProperty('--i', i);
        const a = document.createElement('a');
        a.href = src.getAttribute('href');
        a.dataset.key = key;
        a.innerHTML = '<span class="menu-num" aria-hidden="true"></span><span class="menu-name"></span><span class="menu-arrow" aria-hidden="true">→</span>';
        a.querySelector('.menu-num').textContent = String(i + 1).padStart(2, '0');
        a.querySelector('.menu-name').textContent = src.textContent.trim();
        if (NOTES[key]) {
          const note = document.createElement('span');
          note.className = 'menu-note';
          note.id = `menu-note-${i + 1}`;
          note.setAttribute('aria-hidden', 'true'); // read as the link's description, not its name
          note.textContent = NOTES[key];
          a.append(note);
          a.setAttribute('aria-describedby', note.id);
        }
        li.append(a);
        list.append(li);
        return a;
      });

      const foot = menu.querySelector('.menu-foot');
      const email = document.querySelector('#contact .email');
      if (email) {
        const a = document.createElement('a');
        a.className = 'menu-email';
        a.href = email.getAttribute('href');
        a.textContent = email.textContent.trim();
        foot.append(a);
      }
      const socials = document.querySelectorAll('#contact .socials a');
      if (socials.length) {
        const ul = document.createElement('ul');
        ul.className = 'menu-social';
        socials.forEach((s) => { const li = document.createElement('li'); li.append(s.cloneNode(true)); ul.append(li); });
        foot.append(ul);
      }
      const clock = header.querySelector('.clock');
      if (clock) foot.append(clock.cloneNode(true)); // part 2 keeps its time

      document.body.append(menu);
      toggle.setAttribute('aria-controls', menu.id);

      const here = () => {
        const nav = header.querySelector('nav[data-here]');
        if (nav) return nav.dataset.here;
        let key = '';
        const line = window.innerHeight * 0.4;
        SECTIONS.forEach(([id, k]) => {
          const el = document.getElementById(id);
          if (el && el.getBoundingClientRect().top <= line) key = k;
        });
        const atEnd = window.innerHeight + window.scrollY >= root.scrollHeight - 4;
        if (atEnd && document.getElementById('contact')) key = 'contact';
        return key;
      };

      let timer = 0;
      const reset = () => {
        clearTimeout(timer);
        menu.classList.remove('is-closing');
        root.classList.remove('is-menu');
        toggle.setAttribute('aria-expanded', 'false');
      };
      const close = (leaving) => {
        if (!menu.open) return;
        clearTimeout(timer);
        if (leaving || reduce.matches) {
          reset();
          menu.close();
          if (!leaving) toggle.focus({ preventScroll: true });
          return;
        }
        menu.classList.add('is-closing');
        timer = setTimeout(() => { reset(); menu.close(); toggle.focus({ preventScroll: true }); }, 160);
      };

      toggle.addEventListener('click', () => {
        if (menu.open) return;
        const key = here();
        links.forEach((a) => {
          a.removeAttribute('aria-current');
          const ring = a.querySelector('.menu-ring');
          if (ring) ring.remove();
          if (key && a.dataset.key === key) {
            a.setAttribute('aria-current', 'true');
            a.querySelector('.menu-num').insertAdjacentHTML('beforeend', RING); // a new ring draws itself
          }
        });
        reset();
        root.classList.add('is-menu');
        toggle.setAttribute('aria-expanded', 'true');
        menu.showModal();
        menu.scrollTop = 0;
        closer.focus();
      });
      closer.addEventListener('click', () => close(false));
      menu.addEventListener('cancel', (e) => { e.preventDefault(); close(false); }); // Esc
      menu.addEventListener('close', reset);
      menu.addEventListener('click', (e) => {
        const a = e.target.closest('a[href]');
        if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // a new tab: stay
        close(true);
      });
      phone.addEventListener('change', (e) => { if (!e.matches) close(true); }); // rotated wide
      window.addEventListener('pageshow', (e) => { if (e.persisted && menu.open) close(true); }); // back from the next page
    }
  }
})();

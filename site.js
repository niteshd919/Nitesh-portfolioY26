/* ==========================================================================
   NITESH DIXIT — site behaviour ("Maker's"). Plain JS, no dependencies.
   Shared by the homepage and the case studies.

   1. Housekeeping   clear what the old pages' transition leaves behind
   2. Clock          Bengaluru time in the header and footer, every minute
   3. Photo viewer   <dialog>: open, previous / next, ← →, Esc, focus return;
                     window.SiteViewer.open() for pictures listed by script
   4. Ink            rest the pen (the cursor) and ink leaks from its tip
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
      clocks.forEach((el) => {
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
})();

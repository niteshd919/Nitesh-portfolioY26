/* ==========================================================================
   NITESH DIXIT — homepage behaviour ("Maker's"). Plain JS, no dependencies.
   The clock, the housekeeping and the photo viewer live in site.js.

   Off the clock: the roll. Six photos on one loop of 35mm film bent into a
   ring, seen a little from above. Scrolling through the stage pins it and
   turns the reel a frame at a time; it ends on a taped splice card.
     1. Build      the ring, from the list of frames in the HTML
     2. Measure    sizes from the window, set on .pin as custom properties
     3. Scroll     where the stage is → which frame we're on (the target)
     4. Paint      ease towards the targets: the ring, depth of field, the
                   brackets round the front frame, the HUD
     5. Controls   arrows, look closer (the viewer), rewind, mouse parallax
     6. Start, and teardown
   Nothing reads the layout while the page loads: sizes come from the window,
   and the stage is first measured once the page has loaded.
   ========================================================================== */
(function () {
  'use strict';

  const section = document.getElementById('away');
  const stage = section && section.querySelector('[data-roll]');
  const ring = stage && stage.querySelector('[data-roll-ring]');
  if (!stage || !ring) return;

  const $ = (sel) => stage.querySelector(sel);
  const $$ = (sel) => Array.from(stage.querySelectorAll(sel));
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const rad = (deg) => (deg * Math.PI) / 180;
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  const root = document.documentElement;
  const pin = $('.pin');
  const tiltEl = $('[data-roll-tilt]');
  const brackets = $('[data-roll-brackets]');
  const hit = $('[data-roll-hit]');
  const hint = $('[data-roll-hint]');
  const strips = $$('.bg i');
  const hud = {
    num: $('[data-roll-num]'),
    kind: $('[data-roll-kind]'),
    of: $('[data-roll-of]'),
    cap: $('[data-roll-cap]'),
    time: $('[data-roll-time]'),
    line: $('[data-roll-line]'),
    strip: $('[data-roll-strip]'),
    cells: [],
    look: $('[data-roll-look]'),
    rewind: $('[data-roll-rewind]'),
    rest: $('[data-roll-rest]'),
    prev: $('[data-roll-prev]'),
    next: $('[data-roll-next]'),
  };

  const motionOK = matchMedia('(prefers-reduced-motion: no-preference)');
  const coarse = matchMedia('(pointer: coarse)');
  const ac = new AbortController();
  const signal = ac.signal;


  /* 1. Build ----------------------------------------------------------------
     Seven frames (the six photos and the splice card), each cut into four
     slices so the curve reads smooth: 28 panels round the ring. Every slice
     holds the whole picture, shifted so it shows its own quarter. */
  const photos = $$('[data-roll-frames] > li').map((li) => {
    const img = li.querySelector('img');
    return {
      no: li.dataset.exposure,
      time: li.querySelector('[data-time]').textContent.trim(),
      caption: li.querySelector('[data-caption]').textContent.trim(),
      src: img.getAttribute('src'),
      srcset: img.getAttribute('srcset') || '',
      alt: img.getAttribute('alt') || '',
      w: Number(img.getAttribute('width')) || 0,
      h: Number(img.getAttribute('height')) || 0,
    };
  });
  const PHOTOS = photos.length;
  if (!PHOTOS) return;
  const FRAMES = PHOTOS + 1; // and the splice card
  const LAST = FRAMES - 1;
  const SLICES = 4;
  const N = FRAMES * SLICES;
  const TILT = 12; // degrees: the ring is seen a little from above
  const END = { time: 'The end', caption: 'Taped end to end.' }; // and the link to the rest
  const COUNT = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

  function spliceCard() {
    const card = el('div', 'splice');
    const left = el('div', 'splice-l');
    left.append(el('span', 'splice-label', '◂ End of roll'), el('span', 'splice-fin', 'Fin.'));
    const right = el('div', 'splice-r');
    const title = el('span', 'splice-title');
    title.append('Off the', el('br'), 'clock.');
    right.append(el('span', 'splice-label', 'Roll No. 26 ▸'), title);
    card.append(left, right, el('span', 'splice-note', `${COUNT[PHOTOS] || PHOTOS} frames … rewind ↑`));
    return card;
  }

  const panels = [];
  const pictures = [];
  const built = document.createDocumentFragment();
  for (let f = 0; f < FRAMES; f++) {
    const photo = photos[f];
    for (let k = 0; k < SLICES; k++) {
      const gi = f * SLICES + k;
      const panel = el('div', 'panel');
      panel.style.setProperty('--gi', gi);
      panel.style.setProperty('--k', k);
      const win = el('div', 'win');
      if (photo) {
        const img = el('img');
        img.alt = '';
        img.decoding = 'async';
        img.loading = 'lazy';
        img.draggable = false;
        img.sizes = '400px'; // set to the picture's width by measure()
        img.srcset = photo.srcset;
        img.src = photo.src;
        win.append(img);
        pictures.push(img);
      } else {
        win.append(spliceCard());
      }
      panel.append(win);
      if (k === 0) panel.append(el('span', 'edge edge--top', photo ? `26 ▸ ${photo.no}` : 'Roll 26 ▸'));
      if (k === 2) panel.append(el('span', 'edge edge--bot', photo ? `${photo.no}A` : 'Splice'));
      if (!photo) {
        const cut = el('div', 'tape-cut');
        cut.append(el('i'));
        panel.append(cut);
      }
      built.append(panel);
      panels.push({ el: panel, gi, blur: -1, op: -1 });
    }
  }
  ring.append(built);
  hud.cells = photos.map(() => el('li'));
  hud.strip.replaceChildren(...hud.cells);
  section.classList.add('is-built');


  /* 2. Measure --------------------------------------------------------------
     Everything follows the strip's height H, from the window's size. The
     stage is the pin plus 0.6 windows of scroll a frame. With reduced motion,
     or on a page too short to scroll, it doesn't pin: a fixed 860px, at rest.
     Twelve photos make a big ring (about 1.6 H top to bottom), so once the
     page has loaded H is also capped to keep the ring within 84% of the room
     between the header and the HUD. */
  const G = {};
  let pinned = true;
  let tooShort = false;
  let vh = 0;
  let travel = 0;
  let lastW = 0;
  let lastH = 0;
  const scene = $('.scene');

  function geometry(H) {
    const band = Math.round(H * 0.125);
    const ih = H - 2 * band;
    const iw = Math.round((ih * 400) / 280);
    const gap = Math.max(4, Math.round(H * 0.024));
    const fw = iw + 2 * gap;
    const sw = fw / SLICES;
    const a = 360 / N;
    const r = sw / (2 * Math.tan(Math.PI / N));
    const P = Math.max(1100, r * 3.2);
    // On screen: the front edge reaches down, the back edge up, each scaled
    // by its distance from the eye.
    const t = rad(TILT);
    const reach = r * Math.sin(t) + (H / 2) * Math.cos(t);
    const sFront = P / (P + r * (1 - Math.cos(t)));
    const sBack = P / (P + r * (1 + Math.cos(t)));
    return { H, band, ih, iw, gap, fw, sw, a, r, P, reach, sBack, tall: reach * (sFront + sBack) };
  }

  // room: the scene's height, once the page has loaded (never read before).
  function measure(room) {
    const vw = innerWidth;
    lastW = vw;
    lastH = innerHeight;
    pinned = motionOK.matches && !tooShort;
    vh = pinned ? innerHeight : 860;
    travel = pinned ? Math.round(LAST * 0.6 * vh) : 0;
    section.classList.toggle('is-static', !pinned);
    stage.style.height = `${vh + travel}px`;
    pin.style.height = `${vh}px`;

    let H = Math.round(clamp(Math.min(vh * 0.4, vw * 0.27), 150, 400));
    let g = geometry(H);
    if (room && g.tall > room * 0.84) {
      H = Math.max(150, Math.floor((H * room * 0.84) / g.tall));
      g = geometry(H);
    }
    const { band, ih, iw, gap, fw, sw, a, r, P } = g;
    Object.assign(G, { H, band, ih, iw, gap, fw, sw, a, r, P });

    const s = pin.style;
    s.setProperty('--H', `${H}px`);
    s.setProperty('--band', `${band}px`);
    s.setProperty('--ih', `${ih}px`);
    s.setProperty('--iw', `${iw}px`);
    s.setProperty('--gap', `${gap}px`);
    s.setProperty('--fw', `${fw}px`);
    s.setProperty('--sw', `${sw.toFixed(3)}px`);
    s.setProperty('--a', `${a.toFixed(4)}deg`);
    s.setProperty('--r', `${r.toFixed(2)}px`);
    s.setProperty('--P', `${P.toFixed(1)}px`);

    // The front of the ring sits lower and nearer than the back: lift the
    // scene by half the difference so what you see is centred.
    const lift = (g.reach - g.reach * g.sBack) / 2;
    tiltEl.style.transform = `translateY(${(-lift).toFixed(1)}px) rotate(-3deg)`;

    const sizes = `${iw}px`;
    pictures.forEach((img) => { if (img.sizes !== sizes) img.sizes = sizes; });
    panels.forEach((p) => { p.blur = -1; p.op = -1; }); // repaint the depth of field
  }

  // The brackets are drawn in the accent, unless the accent is ink: then in
  // paper, so they still show on black film.
  function bracketColour() {
    const cs = getComputedStyle(root);
    const accent = cs.getPropertyValue('--accent').trim().toLowerCase();
    const ink = cs.getPropertyValue('--ink').trim().toLowerCase();
    const want = accent && accent === ink ? 'var(--paper)' : '';
    if (want === stage.style.getPropertyValue('--bracket')) return;
    if (want) stage.style.setProperty('--bracket', want);
    else stage.style.removeProperty('--bracket');
  }


  // The caption box is as tall as its longest caption at this width, so the
  // HUD never changes height and the reel never moves. Measured on a copy
  // (not a live region, so nothing is read out), after load and on resize.
  function fitCaption() {
    hud.cap.style.minHeight = '';
    const probe = hud.cap.cloneNode(true);
    probe.removeAttribute('aria-live');
    probe.setAttribute('aria-hidden', 'true');
    probe.className = 'hud-cap';
    Object.assign(probe.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      width: `${hud.cap.getBoundingClientRect().width}px`,
      minHeight: '0',
      visibility: 'hidden',
    });
    hud.cap.parentNode.append(probe);
    const t = probe.querySelector('[data-roll-time]');
    const l = probe.querySelector('[data-roll-line]');
    const r = probe.querySelector('[data-roll-rest]');
    let tallest = 0;
    photos.map((p) => [p.time, p.caption, true]).concat([[END.time, END.caption, false]]).forEach(([time, line, noLink]) => {
      t.textContent = time;
      l.textContent = line;
      r.hidden = noLink;
      tallest = Math.max(tallest, probe.getBoundingClientRect().height);
    });
    probe.remove();
    hud.cap.style.minHeight = `${Math.ceil(tallest)}px`;
  }


  /* 3. Scroll ----------------------------------------------------------------
     u is where the reel is: 0 is the first photo at the front, 6 the splice
     card. As the stage arrives the reel spins in a little; once it's pinned,
     each frame holds for the first and last fifth of its share of the scroll
     and turns in between. */
  const S = { u: -0.45, px: 0, py: 0 }; // shown
  const T = { u: -0.45, px: 0, py: 0 }; // target
  let aim = null; // the frame an arrow asked for, while the page scrolls there

  function readScroll() {
    if (!pinned) return;
    const top = stage.getBoundingClientRect().top;
    let u;
    if (top >= vh) {
      u = -0.45;
    } else if (top > 0) {
      const e = 1 - top / vh;
      u = -0.45 * (1 - e) * (1 - e);
    } else {
      const x = clamp(-top / travel, 0, 1) * LAST;
      const i = Math.min(LAST - 1, Math.floor(x));
      u = i + easeInOutCubic(clamp((x - i - 0.2) / 0.6, 0, 1));
    }
    if (aim != null && Math.abs(u - aim) < 0.02) aim = null;
    if (u !== T.u) {
      T.u = u;
      kick();
    }
  }


  /* 4. Paint -----------------------------------------------------------------
     Each frame the shown values move 12% of the way to their targets; the
     loop stops once they settle. */
  let raf = 0;
  let active = -1;
  let flip = false;
  let bracketsOn = null;
  let hintGone = null;
  let viewing = false;

  function frame() {
    raf = 0;
    let moving = false;
    for (const k of ['u', 'px', 'py']) {
      const d = T[k] - S[k];
      if (Math.abs(d) < 0.0004) {
        S[k] = T[k];
      } else {
        S[k] += d * 0.12;
        moving = true;
      }
    }
    paint();
    if (moving) raf = requestAnimationFrame(frame);
  }
  function kick() {
    if (!raf && !signal.aborted) raf = requestAnimationFrame(frame);
  }

  function paint() {
    const { a, r, P, H } = G;
    const tilt = TILT + S.py * 2;
    const R = -S.u * SLICES * a + S.px * 3;
    ring.style.transform = `translateZ(${(-r).toFixed(2)}px) rotateX(${(-tilt).toFixed(3)}deg) rotateY(${R.toFixed(3)}deg)`;

    // Depth of field: 0 at the front, 1 at the back. Blur in half-pixel steps
    // and opacity in hundredths, written only when they change.
    for (const p of panels) {
      const d = (1 - Math.cos(rad(a * (p.gi - 1.5) + R))) / 2;
      const blur = Math.round(Math.pow(d, 1.6) * H * 0.016 * 2) / 2;
      const op = Math.round((1 - 0.62 * Math.pow(d, 1.3)) * 100) / 100;
      if (blur !== p.blur) {
        p.blur = blur;
        p.el.style.filter = blur ? `blur(${blur}px)` : 'none';
      }
      if (op !== p.op) {
        p.op = op;
        p.el.style.opacity = op;
      }
    }

    // Where the front frame lands on screen: the brackets and the button sit there.
    const near = clamp(Math.round(S.u), 0, LAST);
    const phi = rad(near * SLICES * a + R);
    const x = r * Math.sin(phi);
    const z = r * Math.cos(phi);
    const ts = rad(-tilt);
    const y = -z * Math.sin(ts);
    const zz = z * Math.cos(ts) - r;
    const s = P / (P - zz);
    const place = `translate(${(x * s).toFixed(1)}px, ${(y * s).toFixed(1)}px) scale(${s.toFixed(4)})`;
    brackets.style.transform = place;
    hit.style.transform = place;

    const on = Math.abs(S.u - near) < 0.035 && near < PHOTOS && !viewing;
    if (on !== bracketsOn) {
      bracketsOn = on;
      brackets.classList.toggle('on', on);
    }
    const gone = S.u > 0.12;
    if (gone !== hintGone) {
      hintGone = gone;
      hint.classList.toggle('is-gone', gone);
    }
    if (strips[0]) strips[0].style.transform = `translateX(${(-S.u * 70).toFixed(1)}px) rotate(-7deg)`;
    if (strips[1]) strips[1].style.transform = `translateX(${(S.u * 48).toFixed(1)}px) rotate(4deg)`;
    setActive(near);
  }

  // The HUD follows the frame at the front.
  function setActive(n) {
    if (n === active) return;
    const first = active < 0;
    active = n;
    const photo = photos[n];
    const focused = document.activeElement;

    hud.num.textContent = photo ? photo.no : 'Fin.';
    hud.kind.textContent = photo ? 'Exposure' : 'End of roll';
    hud.of.textContent = photo ? `${n + 1} of ${PHOTOS}` : 'Roll No. 26';
    hud.time.textContent = photo ? photo.time : END.time;
    hud.line.textContent = photo ? photo.caption : END.caption;
    hud.cells.forEach((c, i) => { c.className = i === n ? 'is-now' : i < n ? 'is-seen' : ''; });

    hud.look.hidden = !photo;
    hud.rewind.hidden = Boolean(photo);
    hud.rest.hidden = Boolean(photo);
    hit.hidden = !photo;
    if (photo) hud.look.setAttribute('aria-label', `Look closer at exposure ${photo.no}, ${photo.time}`);
    hud.prev.setAttribute('aria-disabled', String(n === 0));
    hud.next.setAttribute('aria-disabled', String(n === LAST));

    if (!first) { // fade the caption up; two identical animations, so it restarts
      flip = !flip;
      hud.cap.classList.toggle('is-a', flip);
      hud.cap.classList.toggle('is-b', !flip);
    }
    // A control that has just been hidden can't keep focus: pass it on.
    if (focused && focused.hidden && (focused === hud.look || focused === hud.rewind || focused === hud.rest)) {
      (photo ? hud.look : hud.rewind).focus({ preventScroll: true });
    }
  }


  /* 5. Controls --------------------------------------------------------------
     The arrows scroll the page to the point where a frame holds; without the
     pin they turn the reel straight there. */
  // (+1px into each hold; the last one is the very end of the pin.)
  const holdTop = (n) => stage.getBoundingClientRect().top + scrollY + Math.min(travel, (travel * n) / LAST + 1);
  const current = () => (aim != null ? aim : clamp(Math.round(pinned ? T.u : S.u), 0, LAST));

  function goTo(n) {
    n = clamp(n, 0, LAST);
    if (pinned) {
      aim = n;
      scrollTo({ top: Math.round(holdTop(n)), behavior: 'smooth' });
    } else {
      T.u = S.u = n;
      kick();
    }
  }
  // The viewer covered the reel: go straight to the frame it ended on.
  function jumpTo(n) {
    if (pinned) scrollTo({ top: Math.round(holdTop(n)), behavior: 'instant' });
    aim = null;
    T.u = S.u = n;
    kick();
  }

  const viewerList = photos.map((p) => ({
    src: p.src, srcset: p.srcset, alt: p.alt, w: p.w, h: p.h,
    meta: `Exposure ${p.no} · ${p.time}`,
    caption: p.caption,
  }));
  function look(opener) {
    if (!window.SiteViewer || active < 0 || active >= PHOTOS) return;
    viewing = true;
    kick();
    window.SiteViewer.open(viewerList, active, {
      opener,
      onClose(i) {
        viewing = false;
        if (i !== active) jumpTo(i);
        kick();
      },
    });
  }

  const on = (target, type, fn, opts) => target.addEventListener(type, fn, { ...opts, signal });
  on(hud.prev, 'click', () => { if (hud.prev.getAttribute('aria-disabled') !== 'true') goTo(current() - 1); });
  on(hud.next, 'click', () => { if (hud.next.getAttribute('aria-disabled') !== 'true') goTo(current() + 1); });
  on(hud.rewind, 'click', () => goTo(0));
  on(hud.look, 'click', () => look(hud.look));
  on(hit, 'click', () => look(hit));

  // Mouse parallax (never touch): up to ±3° more spin and ±2° more tilt.
  on(pin, 'pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !pinned) return;
    T.px = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1);
    T.py = clamp((e.clientY / innerHeight) * 2 - 1, -1, 1);
    kick();
  }, { passive: true });
  on(pin, 'pointerleave', () => {
    T.px = 0;
    T.py = 0;
    kick();
  });


  /* 6. Start, and teardown ----------------------------------------------- */
  function remeasure() {
    measure();
    fitCaption();
    measure(scene.getBoundingClientRect().height); // now the ring can be fitted to its room
    readScroll();
    kick();
  }
  function onResize() {
    // Phones resize a little as their toolbars slide away; only re-measure
    // for a real change, so the reel doesn't jump under a thumb.
    if (coarse.matches && innerWidth === lastW && Math.abs(innerHeight - lastH) < 120) return;
    remeasure();
  }

  measure(); // window sizes only
  if (!pinned) { S.u = T.u = 0; }
  paint();   // writes only

  let accentWatch = null;
  function start() {
    if (signal.aborted) return;
    // Too short to scroll without the reel's own travel? Then don't pin.
    tooShort = root.scrollHeight - stage.offsetHeight + innerHeight * 0.5 < innerHeight;
    on(window, 'scroll', readScroll, { passive: true });
    on(window, 'resize', onResize, { passive: true });
    on(motionOK, 'change', remeasure);
    if (document.fonts) document.fonts.ready.then(() => { if (!signal.aborted) remeasure(); });
    accentWatch = new MutationObserver(bracketColour);
    accentWatch.observe(root, { attributes: true, attributeFilter: ['style', 'class'] });
    bracketColour();
    measure();
    fitCaption();
    measure(scene.getBoundingClientRect().height); // now the ring can be fitted to its room
    readScroll();
    if (!pinned) T.u = clamp(Math.round(T.u), 0, LAST);
    S.u = T.u; // arrive where the page is, without a spin
    paint();
  }
  if (document.readyState === 'complete') setTimeout(start, 0);
  else on(window, 'load', () => setTimeout(start, 0), { once: true });

  function teardown() {
    ac.abort();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (accentWatch) accentWatch.disconnect();
  }
  on(window, 'pagehide', (e) => { if (!e.persisted) teardown(); });
  window.offTheClock = { teardown, state: () => ({ u: S.u, target: T.u, pinned, active, geometry: { ...G }, travel }) };
})();

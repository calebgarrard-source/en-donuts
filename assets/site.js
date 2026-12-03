/* EN Donuts: the rack of trays, the red LED clock, and the small parts around them. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const head = $('[data-head]');

  /* ---------- header hairline once the page moves ---------- */
  const onScroll = () => head && head.classList.toggle('is-scrolled', scrollY > 4);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- while the page scrolls, trays don't lean out or load photos under the pointer ---------- */
  const root = document.documentElement;
  let scrollQuiet = 0;
  addEventListener('scroll', () => {
    if (!root.classList.contains('is-scrolling')) root.classList.add('is-scrolling');
    clearTimeout(scrollQuiet);
    scrollQuiet = setTimeout(() => root.classList.remove('is-scrolling'), 140);
  }, { passive: true });

  /* ---------- the rack: pull a tray ---------- */
  const rack = $('[data-rack]');
  if (rack) {
    const trays = $$('.tray', rack);
    const firstPhoto = $('.tray__photo', rack);
    const setWidth = () => {
      const w = firstPhoto.getBoundingClientRect().width;
      if (w) rack.style.setProperty('--tray-w', w.toFixed(1) + 'px');
    };
    setWidth();
    if ('ResizeObserver' in window) new ResizeObserver(setWidth).observe(rack);
    else addEventListener('resize', setWidth);

    /* the full photo of a tray loads when a hand reaches for it, so a closed rack costs only its strips */
    const loadFull = t => {
      if (!t) return;
      const box = t.querySelector('.tray__photo');
      let img = box.querySelector('.tray__full');
      if (!img && box.dataset.full) {
        img = document.createElement('img');
        img.className = 'tray__full';
        img.decoding = 'async';
        img.sizes = '(min-width: 1440px) 720px, (min-width: 640px) 54vw, 100vw';
        img.width = +box.dataset.fullW;
        img.height = +box.dataset.fullH;
        img.alt = box.dataset.fullAlt || '';
        img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
        img.srcset = box.dataset.fullSrcset;
        img.src = box.dataset.full;
        box.appendChild(img);
        delete box.dataset.full;
        return;
      }
      if (img && img.complete && img.naturalWidth) img.classList.add('is-loaded');
      else if (img) img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
    };
    trays.filter(t => t.classList.contains('is-open')).forEach(loadFull);
    const reach = e => { const t = e.target.closest && e.target.closest('.tray'); if (t) loadFull(t); };
    /* a pointer that rests on a tray (not one passing over while the page scrolls) loads its photo */
    let dwell = 0;
    rack.addEventListener('pointerover', e => {
      clearTimeout(dwell);
      const t = e.target.closest && e.target.closest('.tray');
      if (t && !root.classList.contains('is-scrolling')) dwell = setTimeout(() => loadFull(t), 90);
    }, { passive: true });
    rack.addEventListener('pointerout', () => clearTimeout(dwell), { passive: true });
    rack.addEventListener('focusin', reach);
    rack.addEventListener('pointerdown', reach, { passive: true });
    /* trays the eye rests on load their photo once the page has been still a moment, so a tap opens at once */
    if ('IntersectionObserver' in window) {
      const waits = new Map();
      const still = new IntersectionObserver(entries => entries.forEach(en => {
        clearTimeout(waits.get(en.target));
        if (en.isIntersecting) waits.set(en.target, setTimeout(() => { loadFull(en.target); still.unobserve(en.target); }, 800));
      }), { threshold: 0.6 });
      trays.forEach(t => still.observe(t));
    }

    const pullX = () => parseFloat(getComputedStyle(rack).getPropertyValue('--pull')) || 0;
    const navH = () => (head ? head.getBoundingClientRect().height : 0);
    let open = trays.find(t => t.classList.contains('is-open')) || null;

    const setState = (t, on) => {
      t.classList.toggle('is-open', on);
      t.querySelector('.tray__pull').setAttribute('aria-expanded', String(on));
    };

    const barH = () => {
      const bar = $('[data-phone-bar]');
      if (!bar || !bar.classList.contains('is-on')) return 0;
      return bar.getBoundingClientRect().height + 20;
    };
    /* how far the page must move so the whole open tray shows, worked out before it opens */
    const revealFor = t => {
      const r = t.getBoundingClientRect();
      const box = t.querySelector('.tray__photo');
      const full = t.querySelector('.tray__full');
      const grow = full ? Math.max(0, full.offsetHeight - box.offsetHeight) : 0;
      const finalH = r.height + grow + t.querySelector('.more').scrollHeight;
      const minTop = navH() + 14;
      const maxBottom = innerHeight - 14 - barH();
      let target = r.top;
      if (r.top + finalH > maxBottom) target = Math.max(minTop, maxBottom - finalH);
      if (r.top < minTop) target = minTop;
      return r.top - target;
    };

    /* the drawer curve, cubic-bezier(.32, .72, 0, 1), so the page moves on the same curve as the tray */
    const curve = (() => {
      const bx = s => 3 * 0.32 * s * (1 - s) * (1 - s) + s * s * s;
      const by = s => 3 * 0.72 * s * (1 - s) * (1 - s) + 3 * s * s * (1 - s) + s * s * s;
      return x => { let lo = 0, hi = 1; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (bx(m) < x) lo = m; else hi = m; } return by((lo + hi) / 2); };
    })();
    /* one motion: the tapped tray stays under the hand while a tray above folds shut, and the page glides
       just enough to show the prices, in step with the unroll; any scroll of the user's own stops it */
    let anchorRun = 0;
    const stopAnchor = () => { anchorRun++; };
    ['wheel', 'touchstart', 'keydown'].forEach(type => addEventListener(type, stopAnchor, { passive: true }));
    const anchor = (t, reveal) => {
      const run = ++anchorRun;
      const top0 = t.getBoundingClientRect().top;
      const dur = reduced() ? 0 : 520;
      const t0 = performance.now();
      const step = now => {
        if (run !== anchorRun) return;
        const p = dur ? Math.min(1, (now - t0) / dur) : 1;
        const diff = t.getBoundingClientRect().top - (top0 - reveal * curve(p));
        if (Math.abs(diff) > 0.5) window.scrollBy(0, diff);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };

    const openTray = t => {
      if (open === t) return;
      loadFull(t);
      const reveal = revealFor(t);
      if (open) setState(open, false);
      setState(t, true);
      open = t;
      anchor(t, reveal);
    };
    const closeTray = t => {
      if (!t) return;
      setState(t, false);
      if (open === t) open = null;
    };

    /* spring with Apple's damping and response; velocity carries over from the hand */
    const settle = (el, from, to, v0, done) => {
      if (reduced()) { el.style.transform = ''; done(); return; }
      el.classList.add('is-settling');
      const response = 0.36;
      const damping = Math.abs(v0) > 450 ? 0.82 : 1;
      const k = Math.pow((2 * Math.PI) / response, 2);
      const c = (4 * Math.PI * damping) / response;
      let x = from, v = v0, last = performance.now();
      const step = now => {
        const dt = Math.min(0.032, (now - last) / 1000);
        last = now;
        v += (-k * (x - to) - c * v) * dt;
        x += v * dt;
        el.style.transform = 'translateX(' + x.toFixed(2) + 'px)';
        if (Math.abs(x - to) < 0.35 && Math.abs(v) < 6) {
          el.style.transform = '';
          el.classList.remove('is-settling');
          done();
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const rubber = (d, dim) => (d * dim * 0.55) / (dim + 0.55 * d);
    const project = v => ((v / 1000) * 0.998) / (1 - 0.998);

    let drag = null;
    let swallowClick = false;
    rack.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const btn = e.target.closest('.tray__pull');
      if (!btn || pullX() === 0) return;
      const t = btn.closest('.tray');
      drag = { t, btn, id: e.pointerId, x0: e.clientX, y0: e.clientY, base: t.classList.contains('is-open') ? pullX() : 0, x: 0, active: false, hist: [] };
    });
    rack.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (!drag.active) {
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          drag.active = true;
          try { drag.btn.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ }
          drag.t.classList.add('is-dragging');
        } else if (Math.abs(dy) > 10) { drag = null; return; } else { return; }
      }
      const P = pullX();
      const min = P * 1.6;
      let x = drag.base + dx;
      if (x > 0) x = rubber(x, 140);
      else if (x < min) x = min - rubber(min - x, 140);
      drag.x = x;
      drag.t.style.transform = 'translateX(' + x.toFixed(2) + 'px)';
      drag.hist.push([e.timeStamp, e.clientX]);
      if (drag.hist.length > 6) drag.hist.shift();
      e.preventDefault();
    });
    const endDrag = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (!d.active) return;
      swallowClick = true;
      setTimeout(() => { swallowClick = false; }, 400);
      d.t.classList.remove('is-dragging');
      let v = 0;
      if (d.hist.length > 1) {
        const [t0, x0] = d.hist[0];
        const [t1, x1] = d.hist[d.hist.length - 1];
        if (t1 > t0) v = ((x1 - x0) / (t1 - t0)) * 1000;
      }
      const P = pullX();
      const wantOpen = d.x + project(v) < P / 2;
      if (wantOpen) openTray(d.t); else closeTray(d.t);
      settle(d.t, d.x, wantOpen ? P : 0, v, () => {});
    };
    rack.addEventListener('pointerup', endDrag);
    rack.addEventListener('pointercancel', endDrag);

    rack.addEventListener('click', e => {
      const btn = e.target.closest('.tray__pull');
      if (!btn) return;
      if (swallowClick) { swallowClick = false; e.preventDefault(); return; }
      const t = btn.closest('.tray');
      if (t.classList.contains('is-open')) closeTray(t); else openTray(t);
    });
    rack.addEventListener('keydown', e => {
      const btn = e.target.closest('.tray__pull');
      if (!btn) return;
      const all = $$('.tray__pull', rack);
      const i = all.indexOf(btn);
      let next = null;
      if (e.key === 'ArrowDown') next = all[i + 1];
      else if (e.key === 'ArrowUp') next = all[i - 1];
      else if (e.key === 'Home') next = all[0];
      else if (e.key === 'End') next = all[all.length - 1];
      else if (e.key === 'Escape' && open) { closeTray(open); return; }
      if (next) { e.preventDefault(); next.focus(); }
    });
    addEventListener('pageshow', () => trays.forEach(t => t.querySelector('.tray__pull').setAttribute('aria-expanded', String(t.classList.contains('is-open')))));
  }

  /* ---------- the lead column stays where it rests while the rack scrolls past ---------- */
  const lead = $('.lead');
  const menuBlock = $('.menu');
  if (lead && menuBlock) {
    const twoCols = matchMedia('(min-width: 640px)');
    let fitting = false;
    const fitLead = () => {
      if (fitting) return;
      fitting = true;
      if (!twoCols.matches) {
        lead.style.removeProperty('--lead-top');
        lead.classList.remove('is-tight');
      } else {
        /* its resting place in the page; pinned there it never moves */
        const rest = menuBlock.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(menuBlock).paddingTop);
        const room = innerHeight - rest - 12;
        lead.classList.remove('is-tight');
        let h = lead.offsetHeight;
        if (h > room) { lead.classList.add('is-tight'); h = lead.offsetHeight; }
        /* still too tall: it rides up until its last line shows, then holds */
        lead.style.setProperty('--lead-top', Math.round(h <= room ? rest : Math.min(rest, innerHeight - h - 12)) + 'px');
      }
      fitting = false;
    };
    fitLead();
    addEventListener('resize', () => requestAnimationFrame(fitLead));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitLead);
    if ('ResizeObserver' in window) new ResizeObserver(() => requestAnimationFrame(fitLead)).observe(lead);
  }

  /* ---------- the red LED clock over the case, and what it says ---------- */
  const HOURS = { 0: [360, 780], 1: [330, 900], 2: [330, 900], 3: [330, 900], 4: [330, 900], 5: [330, 900], 6: [330, 900] };
  const MAP = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
  const SEGS = {
    a: '5,3 7,1 19,1 21,3 19,5 7,5',
    g: '5,22 7,20 19,20 21,22 19,24 7,24',
    d: '5,41 7,39 19,39 21,41 19,43 7,43',
    f: '3,5 5,7 5,18 3,20 1,18 1,7',
    b: '23,5 25,7 25,18 23,20 21,18 21,7',
    e: '3,24 5,26 5,37 3,39 1,37 1,26',
    c: '23,24 25,26 25,37 23,39 21,37 21,26',
  };
  const led = $('[data-led]');
  const statusEl = $('[data-status]');
  const fmt = mins => {
    const h = Math.floor(mins / 60), m = mins % 60;
    return ((h % 12) || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? ' AM' : ' PM');
  };
  const nyNow = () => {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', weekday: 'short', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date());
    const get = type => (parts.find(p => p.type === type) || {}).value;
    const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
    const h = parseInt(get('hour'), 10) % 24;
    const m = parseInt(get('minute'), 10);
    return { wd, h, m, mins: h * 60 + m };
  };
  const statusFor = n => {
    const [o, c] = HOURS[n.wd];
    if (n.mins >= o && n.mins < c) return ['Open now', 'until ' + fmt(c) + ' or sold out'];
    if (n.mins >= 120 && n.mins < o) return ['The fryer’s on', 'doors open at ' + fmt(o)];
    if (n.mins < o) return ['Closed', 'opens at ' + fmt(o) + ' today'];
    return ['Closed', 'opens at ' + fmt(HOURS[(n.wd + 1) % 7][0]) + ' tomorrow'];
  };
  const part = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; };
  let lastStatus = '';
  const setStatus = ([state, detail]) => {
    // the line is a live region, so it only changes when the words do (not on every minute's tick)
    if (state + detail === lastStatus) return;
    lastStatus = state + detail;
    statusEl.replaceChildren(part('status__state', state), part('status__sep', ' · '), part('status__detail', detail));
  };
  let digits = [];
  let ampm = [];
  const buildLed = () => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 150 44');
    svg.setAttribute('focusable', 'false');
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('transform', 'translate(4 0) skewX(-6)');
    const xs = [0, 30, 66, 96];
    xs.forEach(x => {
      const dg = document.createElementNS(ns, 'g');
      dg.setAttribute('transform', 'translate(' + x + ' 0)');
      const segs = {};
      Object.keys(SEGS).forEach(k => {
        const p = document.createElementNS(ns, 'polygon');
        p.setAttribute('points', SEGS[k]);
        p.setAttribute('class', 'seg');
        dg.appendChild(p);
        segs[k] = p;
      });
      g.appendChild(dg);
      digits.push(segs);
    });
    [15, 29].forEach(y => {
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', 58); r.setAttribute('y', y); r.setAttribute('width', 4); r.setAttribute('height', 4);
      r.setAttribute('class', 'seg on');
      g.appendChild(r);
    });
    svg.appendChild(g);
    [['AM', 17], ['PM', 36]].forEach(([label, y]) => {
      const t = document.createElementNS(ns, 'text');
      t.setAttribute('x', 128); t.setAttribute('y', y);
      t.setAttribute('class', 'ampm');
      t.textContent = label;
      svg.appendChild(t);
      ampm.push(t);
    });
    led.appendChild(svg);
  };
  const paint = n => {
    const h12 = (n.h % 12) || 12;
    const vals = [h12 >= 10 ? 1 : -1, h12 % 10, Math.floor(n.m / 10), n.m % 10];
    vals.forEach((v, i) => {
      const lit = v < 0 ? '' : MAP[v];
      Object.keys(digits[i]).forEach(k => digits[i][k].classList.toggle('on', lit.includes(k)));
    });
    ampm[0].classList.toggle('off', n.h >= 12);
    ampm[1].classList.toggle('off', n.h < 12);
  };
  let lastKey = '';
  const tick = () => {
    const n = nyNow();
    const key = n.wd + ':' + n.mins;
    if (key === lastKey) return;
    lastKey = key;
    if (led) paint(n);
    if (statusEl) setStatus(statusFor(n));
    $$('[data-hours] tr').forEach(tr => tr.classList.toggle('is-today', tr.dataset.days.split(',').map(Number).includes(n.wd)));
  };
  if (led) buildLed();
  tick();
  setInterval(tick, 10000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastKey = ''; tick(); } });
  addEventListener('pageshow', () => { lastKey = ''; tick(); });

  /* ---------- which shelf the rack is on ---------- */
  const index = $('[data-index]');
  if (index && 'IntersectionObserver' in window) {
    const links = $$('a', index);
    const byId = new Map(links.map(a => [a.getAttribute('href').slice(1), a]));
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        links.forEach(a => a.removeAttribute('aria-current'));
        const a = byId.get(en.target.id);
        if (a) a.setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-42% 0px -52% 0px' });
    byId.forEach((a, id) => { const el = document.getElementById(id); if (el) io.observe(el); });
  }

  /* ---------- E is for Elena, N is for Nolan ---------- */
  const en = $('[data-en]');
  if (en) {
    if (reduced() || !('IntersectionObserver' in window)) en.classList.add('is-shown');
    else {
      const io = new IntersectionObserver(entries => {
        if (entries.some(x => x.isIntersecting)) { en.classList.add('is-shown'); io.disconnect(); }
      }, { threshold: 0.5 });
      io.observe(en);
    }
  }

  /* ---------- sections sheet on small screens ---------- */
  const menuBtn = $('[data-menu-btn]');
  const sheet = $('[data-sheet]');
  const main = $('main');
  const foot = $('.site-foot');
  const setMenu = (on, focusBack = true) => {
    if (!menuBtn || !sheet) return;
    menuBtn.setAttribute('aria-expanded', String(on));
    menuBtn.setAttribute('aria-label', on ? 'Close sections' : 'Sections');
    sheet.hidden = !on;
    document.body.style.overflow = on ? 'hidden' : '';
    if (main) main.inert = on;
    if (foot) foot.inert = on;
    if (on) { const first = sheet.querySelector('a'); if (first) first.focus(); }
    else if (focusBack) menuBtn.focus();
    updateBar();
  };
  if (menuBtn && sheet) {
    menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
    sheet.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false, false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) setMenu(false); });
    matchMedia('(min-width: 820px)').addEventListener('change', m => { if (m.matches && !sheet.hidden) setMenu(false, false); });
  }

  /* ---------- the phone bar: only when the page shows no call button of its own ---------- */
  const bar = $('[data-phone-bar]');
  const shown = new Set();
  function updateBar() {
    if (!bar) return;
    const on = shown.size === 0 && (!sheet || sheet.hidden) && scrollY > 240;
    bar.classList.toggle('is-on', on);
    bar.setAttribute('aria-hidden', String(!on));
    $$('a', bar).forEach(a => { a.tabIndex = on ? 0 : -1; });
  }
  if (bar && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) shown.add(en.target); else shown.delete(en.target); });
      updateBar();
    });
    $$('[data-cta]').forEach(c => io.observe(c));
    addEventListener('scroll', updateBar, { passive: true });
  }
})();

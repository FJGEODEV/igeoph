/* igeoph.com — nav, reveal, topographic hero, slideshow, world map, filters, lightbox */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  if (/[?&]shot/.test(location.search)) document.documentElement.classList.add('shot');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- nav ---------- */
  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('solid', scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  $('.nav-toggle').addEventListener('click', e => {
    const o = nav.classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', o);
  });
  $$('.nav-links a').forEach(a => a.addEventListener('click', () => nav.classList.remove('open')));

  /* ---------- reveal + image fade-in ---------- */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' }) : null;
  $$('.reveal').forEach(el => io ? io.observe(el) : el.classList.add('in'));
  $$('.jg-i img').forEach(im => { if (im.complete) im.classList.add('ld'); else im.addEventListener('load', () => im.classList.add('ld')); });

  /* ---------- topographic contour field (marching squares over animated noise) ---------- */
  function topo(cv) {
    const ctx = cv.getContext('2d');
    let W, H, dpr, cols, rows, cell, field, raf = 0, t = Math.random() * 100, vis = true;
    const mouse = { x: -1e4, y: -1e4, tx: -1e4, ty: -1e4 };
    const P = new Uint8Array(512); for (let i = 0; i < 256; i++) P[i] = i;
    for (let i = 255; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [P[i], P[j]] = [P[j], P[i]]; }
    for (let i = 0; i < 256; i++) P[i + 256] = P[i];
    const fade = x => x * x * x * (x * (x * 6 - 15) + 10), lerp = (a, b, k) => a + (b - a) * k;
    const grad = (h, x, y) => ((h & 1) ? -x : x) + ((h & 2) ? -y : y) * 0.7;
    function noise(x, y) {
      const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
      const u = fade(x), v = fade(y), a = P[X] + Y, b = P[X + 1] + Y;
      return lerp(lerp(grad(P[a], x, y), grad(P[b], x - 1, y), u), lerp(grad(P[a + 1], x, y - 1), grad(P[b + 1], x - 1, y - 1), u), v);
    }
    function size() {
      const r = cv.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2);
      W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cell = W < 700 ? 12 : 14; cols = Math.ceil(W / cell) + 1; rows = Math.ceil(H / cell) + 1;
      field = new Float32Array(cols * rows);
    }
    function compute() {
      const s = 0.0019, dx = t * 0.05, dy = t * 0.021;
      mouse.x += (mouse.tx - mouse.x) * 0.06; mouse.y += (mouse.ty - mouse.y) * 0.06;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const x = i * cell, y = j * cell;
        let v = noise(x * s + dx, y * s * 1.25 - dy) * 1.0 + noise(x * s * 2.1 - dy, y * s * 2.1 + dx + 7) * 0.45
              + noise(x * s * 4.3 + 3, y * s * 4.3 - dx) * 0.10;
        const mx = x - mouse.x, my = y - mouse.y;
        v += 0.75 * Math.exp(-(mx * mx + my * my) / 22000);            // a hill follows the cursor
        field[j * cols + i] = v;
      }
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      const L0 = -1.0, step = 0.085;
      for (let k = 0; k < 26; k++) {
        const lv = L0 + k * step, major = k % 5 === 0;
        ctx.beginPath();
        for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
          const a = field[j * cols + i], b = field[j * cols + i + 1], c = field[(j + 1) * cols + i + 1], d = field[(j + 1) * cols + i];
          const idx = (a > lv) | ((b > lv) << 1) | ((c > lv) << 2) | ((d > lv) << 3);
          if (idx === 0 || idx === 15) continue;
          const x = i * cell, y = j * cell;
          const e0 = [x + cell * (lv - a) / (b - a), y], e1 = [x + cell, y + cell * (lv - b) / (c - b)],
                e2 = [x + cell * (lv - d) / (c - d), y + cell], e3 = [x, y + cell * (lv - a) / (d - a)];
          const seg = (p, q) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
          switch (idx) {
            case 1: case 14: seg(e3, e0); break; case 2: case 13: seg(e0, e1); break;
            case 3: case 12: seg(e3, e1); break; case 4: case 11: seg(e1, e2); break;
            case 6: case 9: seg(e0, e2); break; case 7: case 8: seg(e3, e2); break;
            case 5: seg(e3, e0); seg(e1, e2); break; case 10: seg(e0, e1); seg(e2, e3); break;
          }
        }
        const hgt = k / 25;
        ctx.strokeStyle = major ? `rgba(232,180,106,${0.30 + hgt * 0.25})` : `rgba(127,200,194,${0.07 + hgt * 0.16})`;
        ctx.lineWidth = major ? 1.1 : 0.7;
        ctx.stroke();
      }
    }
    let f = 0;
    function loop() {
      raf = requestAnimationFrame(loop);
      if (!vis || document.hidden) return;
      if ((f++ & 1) === 0) { t += 0.16; compute(); draw(); }
    }
    size(); compute(); draw();
    addEventListener('resize', () => { size(); compute(); draw(); });
    const host = cv.parentElement;
    host.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mouse.tx = e.clientX - r.left; mouse.ty = e.clientY - r.top; });
    host.addEventListener('pointerleave', () => { mouse.tx = mouse.ty = -1e4; });
    if (io) new IntersectionObserver(es => { vis = es[0].isIntersecting; }).observe(cv);
    if (!reduce) loop();
    return { stop() { cancelAnimationFrame(raf); } };
  }
  const topoCv = $('#topo');
  const topoAnim = topoCv ? topo(topoCv) : null;

  /* ---------- hero slideshow ---------- */
  const slides = $('#slides'), HERO = (window.HERO || []).slice();
  if (slides && HERO.length) {
    for (let i = HERO.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [HERO[i], HERO[j]] = [HERO[j], HERO[i]]; }
    const list = HERO.slice(0, 14), cap = $('#hero-cap');
    let k = -1, cur = null;
    const load = src => new Promise(r => { const im = new Image(); im.onload = im.onerror = () => r(); im.src = src; });
    async function next() {
      k = (k + 1) % list.length; const s = list[k];
      await load(s.src);
      const el = document.createElement('div'); el.className = 'slide';
      el.style.backgroundImage = `url('${s.src}')`; el.style.backgroundColor = s.c;
      el.style.setProperty('--kx', (Math.random() * 4 - 2).toFixed(2) + '%'); el.style.setProperty('--ky', (Math.random() * 4 - 2).toFixed(2) + '%');
      slides.appendChild(el); void el.offsetWidth; el.classList.add('on');
      if (cur) { const old = cur; setTimeout(() => old.remove(), 2000); }
      cur = el;
      if (k === 0 && topoAnim) setTimeout(() => { topoCv.style.display = 'none'; topoAnim.stop(); }, 1900);
      cap.style.opacity = 0;
      setTimeout(() => { cap.innerHTML = (s.cap ? `<b>${s.cap}</b>` : `<b>${s.t}</b>`) + (s.cap ? s.t : 'view album →'); cap.href = s.p; cap.style.opacity = 1; }, 600);
      if (list.length > 1 && !reduce) setTimeout(next, 6500);
    }
    next();
  }

  /* ---------- world map ---------- */
  const mapEl = $('#worldmap');
  if (mapEl && window.L && window.ALBUMS && ALBUMS.length) {
    const map = L.map(mapEl, { scrollWheelZoom: false, worldCopyJump: true, zoomSnap: 0.25, attributionControl: true, minZoom: 1.5, maxZoom: 8 });
    // self-hosted Natural Earth basemap (public domain) — no tile service, no API key
    map.attributionControl.addAttribution('Basemap: <a href="https://www.naturalearthdata.com/">Natural Earth</a>');
    const rnd = L.canvas({ padding: 0.5 });
    const grat = [];
    for (let la = -60; la <= 80; la += 20) grat.push([[la, -540], [la, 540]]);
    for (let lo = -540; lo <= 540; lo += 30) grat.push([[-85, lo], [85, lo]]);
    L.polyline(grat, { renderer: rnd, color: '#7fc8c2', weight: 0.5, opacity: 0.08, interactive: false }).addTo(map);
    fetch('/assets/world.json').then(r => r.json()).then(w => {
      const shift = (rs, d) => rs.map(r => r.map(([a, b]) => [a, b + d]));
      [-360, 0, 360].forEach(d => {
        L.polygon(shift(w.land, d), { renderer: rnd, color: '#2b3442', weight: 0.8, fillColor: '#161b23', fillOpacity: 1, interactive: false }).addTo(map);
        L.polyline(shift(w.borders, d), { renderer: rnd, color: '#323c4b', weight: 0.6, interactive: false }).addTo(map);
      });
      map.eachLayer(l => { if (l instanceof L.Marker) l.setZIndexOffset(1000); });
    });
    const pts = [];
    ALBUMS.forEach(a => {
      const icon = L.divIcon({ className: '', html: `<div class="pin${a.n ? '' : ' dim'}"></div>`, iconSize: [14, 14], iconAnchor: [7, 7] });
      const m = L.marker([a.lat, a.lon], { icon, riseOnHover: true }).addTo(map);
      m.bindTooltip(`${a.img ? `<img src="${a.img}" alt="">` : ''}<div>${a.t}<small>${a.n ? a.n + ' photos' : 'coming soon'}</small></div>`,
        { className: 'tip', direction: 'top', offset: [0, -10], opacity: 1 });
      m.on('click', () => { location.href = a.p; });
      pts.push([a.lat, a.lon]);
    });
    const z = +mapEl.dataset.zoom || 6;
    if (pts.length === 1) map.setView(pts[0], z);
    else map.fitBounds(pts, { padding: [40, 40], maxZoom: z });
    map.on('click', () => map.scrollWheelZoom.enable());
    mapEl.addEventListener('mouseleave', () => map.scrollWheelZoom.disable());
  }

  /* ---------- region filter chips ---------- */
  const chips = $('#chips');
  if (chips) chips.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    $$('.chip', chips).forEach(c => c.classList.toggle('on', c === b));
    const r = b.dataset.r;
    $$('#cards .card').forEach(c => { c.classList.toggle('hide', r !== 'all' && c.dataset.region !== r); c.classList.add('in'); });
  });

  /* ---------- lightbox ---------- */
  const items = $$('.jg-i'), lb = $('#lb');
  if (items.length && lb) {
    const img = $('.lb-img', lb), capEl = $('.lb-cap', lb), exEl = $('.lb-exif', lb), cnt = $('.lb-count', lb);
    let i = 0, open = false, x0 = null;
    function show(n) {
      i = (n + items.length) % items.length; const it = items[i];
      img.classList.add('fade');
      const thumb = it.querySelector('img').currentSrc || it.querySelector('img').src;
      const full = new Image();
      full.onload = () => { img.src = it.href; img.classList.remove('fade'); };
      setTimeout(() => { if (!full.complete) { img.src = thumb; img.classList.remove('fade'); } }, 160);
      full.src = it.href;
      capEl.textContent = it.dataset.cap || '';
      exEl.textContent = (it.dataset.exif || '').replace(/^ · /, '');
      cnt.textContent = `${i + 1} / ${items.length}`;
      [1, -1].forEach(d => { const p = new Image(); p.src = items[(i + d + items.length) % items.length].href; });
      history.replaceState(null, '', '#' + (i + 1));
    }
    function openAt(n) {
      lb.hidden = false; requestAnimationFrame(() => lb.classList.add('on'));
      open = true; document.body.style.overflow = 'hidden'; show(n);
    }
    function close() {
      lb.classList.remove('on'); open = false; document.body.style.overflow = '';
      setTimeout(() => { lb.hidden = true; img.removeAttribute('src'); }, 300);
      history.replaceState(null, '', location.pathname);
    }
    items.forEach((it, n) => it.addEventListener('click', e => { e.preventDefault(); openAt(n); }));
    $('.lb-close', lb).onclick = close;
    $('.lb-prev', lb).onclick = () => show(i - 1);
    $('.lb-next', lb).onclick = () => show(i + 1);
    lb.addEventListener('click', e => { if (e.target === lb || e.target.classList.contains('lb-stage')) close(); });
    addEventListener('keydown', e => {
      if (!open) return;
      if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') show(i + 1); else if (e.key === 'ArrowLeft') show(i - 1);
    });
    lb.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', e => {
      if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 45) show(i + (dx < 0 ? 1 : -1));
    });
    const h = parseInt(location.hash.slice(1), 10);
    if (h >= 1 && h <= items.length) openAt(h - 1);
  }
})();

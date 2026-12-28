/* World Heritage Atlas — /world-heritage/
   Data: /assets/heritage.json (tools/build_heritage.py) + window.WH_VISITED / WH_WISH (from _data/heritage.yml). */
(function () {
  const $ = s => document.querySelector(s);
  const el = $('#whmap');
  if (!el || !window.L) return;
  const VIS = window.WH_VISITED || {}, WISH = new Set((window.WH_WISH || []).map(Number));
  const COL = { v: '#1f9d55', w: '#8b5cf6', n: '#f2c230', r: '#dc3d3d' };
  const LAB = { v: 'Visited', w: 'Wish list', n: 'Not yet', r: 'At risk' };
  const CAT = { C: 'Cultural', N: 'Natural', M: 'Mixed' };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => n.toLocaleString('en-US');

  const map = L.map(el, { worldCopyJump: true, zoomSnap: 0.25, minZoom: 1.6, maxZoom: 10, scrollWheelZoom: false, preferCanvas: true });
  map.attributionControl.addAttribution('Basemap: <a href="https://www.naturalearthdata.com/">Natural Earth</a> · Sites: <a href="https://whc.unesco.org/">UNESCO</a>');
  map.setView([22, 12], 2);
  map.on('click', () => map.scrollWheelZoom.enable());
  el.addEventListener('mouseleave', () => map.scrollWheelZoom.disable());
  const base = L.canvas({ padding: 0.5 }), dots = L.canvas({ padding: 0.5, tolerance: 4 });
  const grat = [];
  for (let la = -60; la <= 80; la += 20) grat.push([[la, -540], [la, 540]]);
  for (let lo = -540; lo <= 540; lo += 30) grat.push([[-85, lo], [85, lo]]);
  L.polyline(grat, { renderer: base, color: '#8fb3c4', weight: 0.5, opacity: 0.35, interactive: false }).addTo(map);
  fetch('/assets/world.json').then(r => r.json()).then(w => {
    const shift = (rs, d) => rs.map(r => r.map(([a, b]) => [a, b + d]));
    [-360, 0, 360].forEach(d => {
      L.polygon(shift(w.land, d), { renderer: base, color: '#cfc6b3', weight: 0.7, fillColor: '#fbf8f0', fillOpacity: 1, interactive: false }).addTo(map);
      L.polyline(shift(w.borders, d), { renderer: base, color: '#d9d0bd', weight: 0.6, interactive: false }).addTo(map);
    });
    layers.forEach(l => l.bringToFront());
  });

  let SITES = [], byId = {}, layers = [];
  const state = { on: { v: 1, w: 1, n: 1, r: 1 }, k: '', q: '', shown: 150 };
  const status = s => VIS[s.id] ? 'v' : WISH.has(s.id) ? 'w' : (s.d || s.r) ? 'r' : 'n';
  const RAD = { v: 6.5, w: 5.5, r: 4, n: 3.4 };
  const ORDER = { n: 0, r: 1, w: 2, v: 3 };          // draw order: yellow first, green on top

  function popup(s) {
    const v = VIS[s.id], st = s.st;
    const risk = [s.d ? 'On UNESCO’s <b>In Danger</b> list' : '', s.r ? 'In a <b>Do Not Travel</b> advisory country' : ''].filter(Boolean).join('<br>');
    return `<div class="whp">${v && v.img ? `<a href="${v.p}"><img src="${v.img}" alt=""></a>` : ''}
      <div class="whp-b"><span class="whp-s" style="--c:${COL[st]}">${LAB[st]}</span>
      <h3>${esc(s.n)}</h3><p>${esc(s.c)} · ${CAT[s.k] || ''} · inscribed ${s.y}</p>
      ${risk ? `<p class="whp-r">${risk}</p>` : ''}
      <p class="whp-l">${v ? `<a href="${v.p}">My photos: ${esc(v.t)} →</a>` : ''}
      <a href="https://whc.unesco.org/en/list/${s.id}/" target="_blank" rel="noopener">UNESCO #${s.id} ↗</a></p></div></div>`;
  }

  function match(s) {
    if (!state.on[s.st]) return false;
    if (state.k && s.k !== state.k) return false;
    if (state.q && !(s.n + ' ' + s.c).toLowerCase().includes(state.q)) return false;
    return true;
  }

  function draw() {
    layers.forEach(l => map.removeLayer(l)); layers = [];
    const vis = SITES.filter(match).sort((a, b) => ORDER[a.st] - ORDER[b.st]);
    vis.forEach(s => {
      const st = s.st, m = L.circleMarker([s.lat, s.lon], {
        renderer: dots, radius: RAD[st], color: st === 'n' ? '#b08a12' : '#fff', weight: st === 'n' ? 0.8 : 1.6,
        fillColor: COL[st], fillOpacity: st === 'n' ? 0.85 : 1
      });
      m.bindTooltip(esc(s.n), { className: 'wht', direction: 'top', offset: [0, -6] });
      m.bindPopup(() => popup(s), { className: 'whpop', maxWidth: 300, minWidth: 240 });
      m.addTo(map); s.m = m; layers.push(m);
    });
    list(vis);
  }

  function row(s) {
    const v = VIS[s.id];
    return `<div class="wr"><i class="dot ${s.st}"></i><button data-id="${s.id}">${esc(s.n)}</button>
      <span>${esc(s.c)}</span><span class="wr-y">${s.y}</span>
      ${v ? `<a href="${v.p}">photos →</a>` : `<a href="https://whc.unesco.org/en/list/${s.id}/" target="_blank" rel="noopener">UNESCO ↗</a>`}</div>`;
  }
  function list(vis) {
    const sorted = vis.slice().sort((a, b) => a.c.localeCompare(b.c) || a.n.localeCompare(b.n));
    $('#wh-count').textContent = `${fmt(sorted.length)} shown`;
    $('#wh-list').innerHTML = sorted.slice(0, state.shown).map(row).join('') || '<p class="wh-hint">No sites match.</p>';
    $('#wh-more').hidden = sorted.length <= state.shown;
  }

  function focus(id) {
    const s = byId[id]; if (!s) return;
    if (!s.m || !map.hasLayer(s.m)) { state.on[s.st] = 1; syncLegend(); state.q = ''; $('#wh-q').value = ''; draw(); }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    map.flyTo([s.lat, s.lon], Math.max(map.getZoom(), 5), { duration: 0.9 });
    map.once('moveend', () => s.m.openPopup());
  }
  function syncLegend() { document.querySelectorAll('#wh-legend .wl').forEach(b => b.classList.toggle('on', !!state.on[b.dataset.s])); }

  fetch('/assets/heritage.json').then(r => r.json()).then(data => {
    SITES = data.sites; SITES.forEach(s => { s.st = status(s); byId[s.id] = s; });
    const cnt = { v: 0, w: 0, n: 0, r: 0 }; SITES.forEach(s => cnt[s.st]++);
    Object.keys(cnt).forEach(k => $('#n-' + k).textContent = fmt(cnt[k]));
    $('#wh-total').textContent = fmt(SITES.length);
    $('#wh-upd').textContent = 'data as of ' + data.meta.updated;
    // countries: count each single-country site's country; a transboundary site adds one only if none of its countries is counted yet
    const seen = SITES.filter(s => s.st === 'v'), cs = new Set();
    seen.filter(s => !s.c.includes(',')).forEach(s => cs.add(s.c));
    seen.filter(s => s.c.includes(',')).forEach(s => { const p = s.c.split(', '); if (!p.some(c => cs.has(c))) cs.add(p[0]); });
    $('#st-v').textContent = cnt.v; $('#st-c').textContent = cs.size;
    $('#st-p').textContent = (100 * cnt.v / SITES.length).toFixed(1) + '%';
    document.querySelectorAll('#wh-been li').forEach(li => { const s = byId[li.dataset.id]; li.textContent = s ? s.n : '#' + li.dataset.id; });
    $('#wh-wish').innerHTML = [...WISH].map(id => byId[id]).filter(Boolean)
      .map(s => `<li><button data-id="${s.id}"><i class="dot ${s.st}"></i>${esc(s.n)}</button><span>${esc(s.c)}</span></li>`).join('');
    draw();
  });

  $('#wh-legend').addEventListener('click', e => {
    const b = e.target.closest('.wl'); if (!b) return;
    state.on[b.dataset.s] = state.on[b.dataset.s] ? 0 : 1; syncLegend(); draw();
  });
  $('#wh-cats').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    document.querySelectorAll('#wh-cats button').forEach(x => x.classList.toggle('on', x === b));
    state.k = b.dataset.k; draw();
  });
  let t; $('#wh-q').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim().toLowerCase(); state.shown = 150; draw(); }, 180); });
  $('#wh-more').addEventListener('click', () => { state.shown += 300; list(SITES.filter(match)); });
  document.addEventListener('click', e => {
    const b = e.target.closest('#wh-list button[data-id], #wh-wish button[data-id]'); if (b) focus(+b.dataset.id);
  });
})();

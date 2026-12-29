/* World Heritage Atlas — /world-heritage/
   Data: /assets/heritage.json (tools/build_heritage.py)
         window.WH_VISITED (sites with an album), WH_WISH, WH_BEEN (visited, no photos) from _data/heritage*.yml
   Edit mode: the owner unlocks it with a GitHub token (kept only in this browser); ticking a box
   commits _data/heritage_been.yml through the GitHub API and the site rebuilds in about a minute. */
(function () {
  const $ = s => document.querySelector(s);
  const el = $('#whmap');
  if (!el || !window.L) return;
  const REPO = 'FJGEODEV/igeoph', FILE = '_data/heritage_been.yml', API = `https://api.github.com/repos/${REPO}`;
  const VIS = window.WH_VISITED || {}, WISH = new Set((window.WH_WISH || []).map(Number));
  const BUILT = new Set((window.WH_BEEN || []).map(Number));
  const COL = { v: '#1f9d55', w: '#8b5cf6', n: '#f2c230', r: '#dc3d3d' };
  const LAB = { v: 'Visited', w: 'Wish list', n: 'Not yet', r: 'At risk' };
  const CAT = { C: 'Cultural', N: 'Natural', M: 'Mixed' };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => n.toLocaleString('en-US');
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
               set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };

  // BEEN = what the built site says + this browser's ticks that have not reached the built site yet
  const pend = JSON.parse(ls.get('wh_pending') || '{}');          // {id: true|false}
  for (const id in pend) if (BUILT.has(+id) === pend[id]) delete pend[id];
  ls.set('wh_pending', JSON.stringify(pend));
  const BEEN = new Set(BUILT);
  for (const id in pend) pend[id] ? BEEN.add(+id) : BEEN.delete(+id);
  let EDIT = !!ls.get('wh_token');

  const map = L.map(el, { worldCopyJump: true, zoomSnap: 0.25, minZoom: 1.6, maxZoom: 10, scrollWheelZoom: false, preferCanvas: true });
  map.attributionControl.addAttribution('Basemap: <a href="https://www.naturalearthdata.com/">Natural Earth</a> · Sites: <a href="https://whc.unesco.org/">UNESCO</a>');
  map.setView([22, 12], 2);
  map.on('click', () => map.scrollWheelZoom.enable());
  el.addEventListener('mouseleave', () => map.scrollWheelZoom.disable());
  map.createPane('basemap'); map.getPane('basemap').style.zIndex = 350; map.getPane('basemap').style.pointerEvents = 'none';
  const base = L.canvas({ padding: 0.5, pane: 'basemap' }), dots = L.canvas({ padding: 0.5, tolerance: 4 });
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
  });

  // country names (Natural Earth label points); shown by zoom, under the dots, never clickable
  map.createPane('labels'); map.getPane('labels').style.zIndex = 390; map.getPane('labels').style.pointerEvents = 'none';
  let CL = [];
  fetch('/assets/countries.json').then(r => r.json()).then(list => {
    CL = list.map(([n, lat, lon, z]) => ({ z, m: L.marker([lat, lon], { pane: 'labels', interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'cl' + (z < 2.5 ? ' cl-big' : z >= 4 ? ' cl-sm' : ''), html: `<span>${esc(n)}</span>`, iconSize: null }) }) }));
    labels();
  });
  function labels() {
    const zm = map.getZoom() + 0.7;
    CL.forEach(c => { const on = c.z <= zm; if (on && !map.hasLayer(c.m)) c.m.addTo(map); else if (!on && map.hasLayer(c.m)) map.removeLayer(c.m); });
  }
  map.on('zoomend', labels);

  let SITES = [], byId = {}, layers = [];
  const state = { on: { v: 1, w: 1, n: 1, r: 1 }, k: '', q: '', shown: 150 };
  const status = s => (VIS[s.id] || BEEN.has(s.id)) ? 'v' : WISH.has(s.id) ? 'w' : (s.d || s.r) ? 'r' : 'n';
  const RAD = { v: 6.5, w: 5.5, r: 4, n: 3.4 };
  const ORDER = { n: 0, r: 1, w: 2, v: 3 };          // draw order: yellow first, green on top

  const box = (s, label) => !EDIT ? '' : VIS[s.id]
    ? `<label class="wc" title="Has an album"><input type="checkbox" checked disabled>${label ? '<span>Visited (album)</span>' : ''}</label>`
    : `<label class="wc" title="I've been here"><input type="checkbox" class="wc-in" data-id="${s.id}"${BEEN.has(s.id) ? ' checked' : ''}>${label ? '<span>I’ve been here</span>' : ''}</label>`;

  function popup(s) {
    const v = VIS[s.id], st = s.st;
    const risk = [s.d ? 'On UNESCO’s <b>In Danger</b> list' : '', s.r ? 'In a <b>Do Not Travel</b> advisory country' : ''].filter(Boolean).join('<br>');
    return `<div class="whp">${v && v.img ? `<a href="${v.p}"><img src="${v.img}" alt=""></a>` : ''}
      <div class="whp-b"><span class="whp-s" style="--c:${COL[st]}">${st === 'v' && !v ? 'Visited · no photos yet' : LAB[st]}</span>
      <h3>${esc(s.n)}</h3><p>${esc(s.c)} · ${CAT[s.k] || ''} · inscribed ${s.y}</p>
      ${risk ? `<p class="whp-r">${risk}</p>` : ''}
      ${box(s, true)}
      <p class="whp-l">${v ? `<a href="${v.p}">My photos: ${esc(v.t)} →</a>` : ''}
      <a href="https://whc.unesco.org/en/list/${s.id}/" target="_blank" rel="noopener">UNESCO #${s.id} ↗</a></p></div></div>`;
  }

  function match(s) {
    if (!state.on[s.st]) return false;
    if (state.k && s.k !== state.k) return false;
    if (state.q && !(s.n + ' ' + s.c + ' ' + s.id).toLowerCase().includes(state.q)) return false;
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
    return `<div class="wr${EDIT ? ' wr-e' : ''}"><i class="dot ${s.st}"></i><button data-id="${s.id}">${esc(s.n)}</button>${box(s)}
      <span>${esc(s.c)}</span><span class="wr-y">${s.y}</span>
      ${v ? `<a href="${v.p}">photos →</a>` : `<a href="https://whc.unesco.org/en/list/${s.id}/" target="_blank" rel="noopener">UNESCO ↗</a>`}</div>`;
  }
  function list(vis) {
    const sorted = (vis || SITES.filter(match)).slice().sort((a, b) => a.c.localeCompare(b.c) || a.n.localeCompare(b.n));
    $('#wh-count').textContent = `${fmt(sorted.length)} shown`;
    $('#wh-list').innerHTML = sorted.slice(0, state.shown).map(row).join('') || '<p class="wh-hint">No sites match.</p>';
    $('#wh-more').hidden = sorted.length <= state.shown;
  }

  function panels() {
    const cnt = { v: 0, w: 0, n: 0, r: 0 }; SITES.forEach(s => { if (s.st in cnt) cnt[s.st]++; });
    ['v', 'w', 'n', 'r'].forEach(k => $('#n-' + k).textContent = fmt(cnt[k]));
    // countries: each single-country site counts its country; a transboundary one adds one only if none is counted yet
    const seen = SITES.filter(s => s.st === 'v'), cs = new Set();
    seen.filter(s => !s.c.includes(',')).forEach(s => cs.add(s.c));
    seen.filter(s => s.c.includes(',')).forEach(s => { const p = s.c.split(', '); if (!p.some(c => cs.has(c))) cs.add(p[0]); });
    $('#st-v').textContent = cnt.v; $('#st-c').textContent = cs.size;
    $('#st-p').textContent = (100 * cnt.v / SITES.length).toFixed(1) + '%';
    $('#st-w').textContent = SITES.filter(s => s.st === 'w').length;
    const b2 = [...BEEN].filter(id => !VIS[id]).map(id => byId[id]).filter(Boolean).sort((a, b) => a.c.localeCompare(b.c) || a.n.localeCompare(b.n));
    $('#wh-been2-wrap').hidden = !b2.length;
    $('#wh-been2').innerHTML = b2.map(s => `<li><button data-id="${s.id}"><i class="dot v"></i>${esc(s.n)}</button>${box(s)}<span>${esc(s.c)}</span></li>`).join('');
    $('#wh-wish').innerHTML = [...WISH].map(id => byId[id]).filter(s => s && s.st !== 'v')      // visited ones drop off the list
      .map(s => `<li><button data-id="${s.id}"><i class="dot ${s.st}"></i>${esc(s.n)}</button>${box(s)}<span>${esc(s.c)}</span></li>`).join('');
  }

  function focus(id) {
    const s = byId[id]; if (!s) return;
    if (!s.m || !map.hasLayer(s.m)) { state.on[s.st] = 1; syncLegend(); state.q = ''; $('#wh-q').value = ''; draw(); }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    map.flyTo([s.lat, s.lon], Math.max(map.getZoom(), 5), { duration: 0.9 });
    map.once('moveend', () => s.m.openPopup());
  }
  function syncLegend() { document.querySelectorAll('#wh-legend .wl').forEach(b => b.classList.toggle('on', !!state.on[b.dataset.s])); }
  function refresh() { SITES.forEach(s => { s.st = status(s); }); panels(); draw(); }

  /* ---------- edit mode: save ticks to GitHub ---------- */
  const say = (t, bad) => { const e = $('#wh-save'); e.textContent = t; e.className = bad ? 'bad' : ''; };
  const b64e = s => btoa(unescape(encodeURIComponent(s))), b64d = s => decodeURIComponent(escape(atob(s.replace(/\s/g, ''))));
  const gh = (path, opt = {}) => fetch(API + path, { ...opt, headers: { Authorization: 'Bearer ' + ls.get('wh_token'),
    Accept: 'application/vnd.github+json', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
  let queue = Promise.resolve(), timer;
  function save() {
    clearTimeout(timer);
    timer = setTimeout(() => { queue = queue.then(commit).catch(e => say('Not saved: ' + e.message + ' — try again', true)); }, 900);
  }
  async function commit() {
    const ops = JSON.parse(ls.get('wh_pending') || '{}'); if (!Object.keys(ops).length) return;
    say('Saving…');
    const r = await gh(`/contents/${FILE}?ref=main`);
    let sha, ids = new Set(), before = '';
    if (r.ok) { const j = await r.json(); sha = j.sha; (b64d(j.content).match(/^\s*-\s*\d+/gm) || []).forEach(l => ids.add(+l.replace(/\D/g, ''))); }
    else if (r.status !== 404) throw new Error(r.status === 401 ? 'token rejected' : 'GitHub ' + r.status);
    before = [...ids].sort((a, b) => a - b).join();
    for (const id in ops) ops[id] ? ids.add(+id) : ids.delete(+id);
    if ([...ids].sort((a, b) => a - b).join() === before) { say(`Saved ✓ (${ids.size} without photos)`); return; }
    const sorted = [...ids].sort((a, b) => a - b);
    const body = '# World Heritage sites visited without photos on this site (green on /world-heritage/).\n' +
      '# Managed by the checkboxes in the atlas\'s edit mode; you can also edit it by hand.\n' +
      (sorted.length ? sorted.map(id => `- ${id}   # ${(byId[id] ? byId[id].n + ' (' + byId[id].c + ')' : '').replace(/\s+/g, ' ').slice(0, 110)}`).join('\n') + '\n' : '[]\n');
    const names = Object.keys(ops).map(id => (ops[id] ? '+' : '−') + (byId[id] ? byId[id].n.slice(0, 40) : id));
    const w = await gh(`/contents/${FILE}`, { method: 'PUT', body: JSON.stringify({ message: 'Heritage visited: ' + names.join(', ').slice(0, 200),
      content: b64e(body), branch: 'main', ...(sha ? { sha } : {}) }) });
    if (w.status === 409 || w.status === 422) return commit();               // file changed meanwhile: retry on the new version
    if (!w.ok) throw new Error(w.status === 403 || w.status === 404 ? 'token cannot write to ' + REPO : 'GitHub ' + w.status);
    // keep the ops in localStorage until the rebuilt page includes them (handled on load); just note success
    const left = JSON.parse(ls.get('wh_pending') || '{}');
    say(Object.keys(left).length > Object.keys(ops).length ? 'Saving…' : `Saved ✓ (${sorted.length} without photos) — live in about a minute`);
  }
  function setEdit(on) {
    EDIT = on; $('#wh-editbar').hidden = !on; $('#wh-edit').textContent = on ? '✎ Editing' : '✎ Edit';
    if (SITES.length) { panels(); list(); map.closePopup(); }
  }
  $('#wh-edit').addEventListener('click', async () => {
    if (EDIT) return $('#wh-editbar').scrollIntoView({ behavior: 'smooth', block: 'center' });
    const t = (prompt('Owner edit mode\n\nPaste a GitHub token with "Contents: Read and write" on ' + REPO +
      '.\nIt is stored only in this browser and sent only to api.github.com.') || '').trim();
    if (!t) return;
    ls.set('wh_token', t);
    const r = await gh('').catch(() => null), j = r && r.ok ? await r.json() : null;
    if (!j || !(j.permissions && j.permissions.push)) { ls.set('wh_token', null); alert('That token cannot write to ' + REPO + '.'); return; }
    setEdit(true); say('');
  });
  $('#wh-lock').addEventListener('click', () => { ls.set('wh_token', null); setEdit(false); });
  document.addEventListener('change', e => {
    const c = e.target.closest('input.wc-in'); if (!c || !EDIT) return;
    const id = +c.dataset.id, on = c.checked;
    on ? BEEN.add(id) : BEEN.delete(id);
    const p = JSON.parse(ls.get('wh_pending') || '{}'); p[id] = on; ls.set('wh_pending', JSON.stringify(p));
    const s = byId[id], open = s && s.m && s.m.isPopupOpen();
    refresh();
    if (open && s.m) s.m.openPopup();
    save();
  });

  fetch('/assets/heritage.json').then(r => r.json()).then(data => {
    SITES = data.sites; SITES.forEach(s => { byId[s.id] = s; s.st = status(s); });
    $('#wh-total').textContent = fmt(SITES.length);
    $('#wh-upd').textContent = 'data as of ' + data.meta.updated;
    document.querySelectorAll('#wh-been li').forEach(li => { const s = byId[li.dataset.id]; li.textContent = s ? s.n : '#' + li.dataset.id; });
    setEdit(EDIT);
    refresh();
    if (EDIT && Object.keys(pend).length) save();                            // finish saves interrupted by closing the page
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
  $('#wh-more').addEventListener('click', () => { state.shown += 300; list(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('#wh-list button[data-id], #wh-wish button[data-id], #wh-been2 button[data-id]'); if (b) focus(+b.dataset.id);
  });
})();

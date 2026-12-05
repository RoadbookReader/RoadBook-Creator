/* ============================================================
   12k. Plusieurs traces (roadbooks) côte à côte
   S = la trace active (celle dont le roadbook est à droite). Les autres sont rangées dans OTH :
   chacune est un instantané complet (comme un fichier projet), dessiné en couleur sur la carte.
   Un clic sur une trace de la carte (ou sur sa ligne dans la liste) l'active.
   ============================================================ */
const TR_COLORS = ['#e4572e', '#1d4ed8', '#16a34a', '#c026d3', '#d97706', '#0891b2', '#be123c', '#4d7c0f'];
let OTH = [];      // traces inactives : { id, snap } ; l'ordre de la liste est fixe : la trace active garde sa place (trPos)
let trPos = 0;     // place de la trace active dans la liste complète
const trLayer = L.layerGroup().addTo(map);
const trId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const trUsed = () => [S.color, ...OTH.map(t => t.snap.color)].filter(Boolean);
function trNextColor() { const u = trUsed(); return TR_COLORS.find(c => !u.includes(c)) || TR_COLORS[u.length % TR_COLORS.length]; }
function trSnap() { return JSON.parse(JSON.stringify(snapshot())); }
function trRows() { const r = OTH.slice(); r.splice(Math.min(trPos, r.length), 0, { id: S.trId || (S.trId = trId()), cur: true }); return r; }
function trAdd() {      // avant de charger un fichier : la trace en cours (si elle existe) est rangée, le fichier devient la dernière trace et l'active
  if (!S.trId) S.trId = trId();
  if (!(S.ll.length > 1 || S.notes.length)) { S.color = S.color || TR_COLORS[0]; return; }
  if (!S.color) S.color = TR_COLORS[0];
  OTH.splice(Math.min(trPos, OTH.length), 0, { id: S.trId, snap: trSnap() });
  trPos = OTH.length; S.trId = trId(); S.color = trNextColor();
}
function trSwitch(id, quiet) {
  const rs = trRows(), j = rs.findIndex(t => t.id === id); if (j < 0 || rs[j].cur) return;
  if (drawing) setDrawing(false);
  const target = rs[j], old = { id: S.trId, snap: trSnap() };
  const nr = rs.map(x => x.cur ? old : x);
  trPos = j; OTH = nr.filter((_, k) => k !== j); S.trId = id;
  const g0 = G; restore(target.snap, true); if (g0 && !G) G = g0;
  if (quiet) return;
  $('#rbName').value = S.name; $('#routeMode').value = S.routeMode; HIST.length = 0;
  renderAll(); renderTrack(true); setDirty(true);
}
function trRemove(id) {
  const rs = trRows(), i = rs.findIndex(t => t.id === id); if (i < 0) return;
  if (rs[i].cur) {      // on retire la trace active : sa voisine devient active
    if (rs.length < 2) return;
    const nr = rs.filter(x => !x.cur), k = Math.min(trPos, nr.length - 1), target = nr[k];
    trPos = k; OTH = nr.filter((_, q) => q !== k); S.trId = target.id;
    const g0 = G; restore(target.snap, true); if (g0 && !G) G = g0;
    $('#rbName').value = S.name; HIST.length = 0; renderAll(); renderTrack(true);
  } else { OTH = OTH.filter(t => t.id !== id); if (i < trPos) trPos--; }
  renderTrack(); setDirty(true); save();
}
function trReorder(from, to) {      // déplace la trace de la place `from` à la place `to` ; l'ordre est aussi celui de l'export en lot
  const rs = trRows(); if (from < 0 || to < 0 || from >= rs.length || to >= rs.length || from === to) return;
  rs.splice(to, 0, rs.splice(from, 1)[0]);
  trPos = rs.findIndex(t => t.cur); OTH = rs.filter(t => !t.cur);
  renderTrack(); setDirty(true); save();
}
function trKm(o) { let d = 0; const l = o.ll || []; for (let i = 1; i < l.length; i++) d += haversine(l[i - 1], l[i]); return d / 1000; }
function trRender() {
  trLayer.clearLayers();
  line.setStyle({ color: S.color || TR_COLORS[0] });
  for (const t of OTH) {
    const ll = t.snap.ll || []; if (ll.length < 2) continue;
    L.polyline(ll, { color: '#fff', weight: 8, opacity: 0.8, interactive: false }).addTo(trLayer);
    L.polyline(ll, { color: t.snap.color || '#888', weight: 4.5, opacity: 0.9, interactive: false }).addTo(trLayer);
    L.polyline(ll, { weight: 22, opacity: 0, bubblingMouseEvents: false }).on('click', () => trSwitch(t.id)).bindTooltip(esc(t.snap.name || ''), { sticky: true }).addTo(trLayer);
  }
  let p = document.getElementById('trPanel');
  if (!OTH.length) { if (p) p.remove(); return; }
  if (!p) { p = document.createElement('div'); p.id = 'trPanel'; document.getElementById('mapwrap').appendChild(p); L.DomEvent.disableClickPropagation(p); L.DomEvent.disableScrollPropagation(p); }
  const row = (id, color, name, km, cur) => `<div class="trr${cur ? ' cur' : ''}" data-id="${id}"><b class="trg" title="${esc(gpsOffT('Glisser pour changer l’ordre', 'Drag to reorder'))}">⠿</b><i style="background:${color}"></i><span class="trn" title="${esc(name)}">${esc(name || '—')}</span><small>${km.toFixed(1).replace('.', ',')} km</small><b class="trx" data-id="${id}" title="${esc(gpsOffT('Retirer cette trace', 'Remove this track'))}">✕</b></div>`;
  p.innerHTML = `<div class="trh">${esc(gpsOffT('Traces', 'Tracks'))} <small>${OTH.length + 1}</small></div>` + trRows().map(t => t.cur ? row(t.id, S.color || TR_COLORS[0], S.name, trKm(S), true) : row(t.id, t.snap.color || '#888', t.snap.name, trKm(t.snap), false)).join('');
}
let trDragged = false;
document.addEventListener('click', e => {
  if (trDragged && e.target.closest && e.target.closest('#trPanel')) { e.stopPropagation(); return; }
  const x = e.target.closest && e.target.closest('#trPanel .trx');
  if (x) { e.stopPropagation(); const id = x.dataset.id; ask(gpsOffT('Retirer cette trace ?', 'Remove this track?'), gpsOffT('La trace et son roadbook seront retirés de l’ensemble (pense à enregistrer ou exporter avant).', 'The track and its roadbook will be removed (save or export first).'), gpsOffT('Retirer', 'Remove'), () => trRemove(id)); return; }
  const r = e.target.closest && e.target.closest('#trPanel .trr');
  if (r && !r.classList.contains('cur')) trSwitch(r.dataset.id);
});

/* ---------- Export en lot : un GPX par trace (même mode et mêmes options), dans un seul fichier .zip ---------- */
function zipStore(files) {      // files : [{name, text}] -> Blob .zip (sans compression, noms en UTF-8)
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) | (((d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate()) << 16);
  for (const f of files) {
    const nm = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(10, dt >>> 0, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true);
    parts.push(h.buffer, nm, data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(12, dt >>> 0, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    cen.push(c.buffer, nm); off += 30 + nm.length + data.length;
  }
  const csz = cen.reduce((a, b) => a + b.byteLength, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, e.buffer], { type: 'application/zip' });
}
const BATCH_MODES = [['proj', 'Roadbook + Projet'], ['full', 'Roadbook complet'], ['rb', 'Mode Roadbook'], ['trace', 'Mode Trace'], ['orient', 'Mode Orientation']];
function batchDialog(mode0, reg0) {      // fenêtre « Exporter les traces en lot » : un mode d'export et un règlement par trace
  const rst = regLoad(), rall = regAll(rst), rs = trRows();
  const info = t => { const o = t.cur ? S : t.snap, nn = (o.notes || []).length, ok = nn > 0 && (o.ll || []).length > 1; return { name: o.name || '—', km: trKm(o), nn, ok, color: t.cur ? S.color : t.snap.color, desc: (o.notes || []).some(n => n.wp && !n.wp.descOff && ((n.wp.desc || '').trim() || (n.wp.descB || []).length)) }; };
  const mOpt = sel => BATCH_MODES.map(([v, l]) => `<option value="${v}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const rOpt = sel => `<option value="">${esc(gpsOffT('Aucun', 'None'))}</option>` + rall.map(p => `<option value="${p.id}"${p.id === sel ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
  const rows = rs.map(t => { const i = info(t); return `<div class="brow" data-id="${t.id}" data-desc="${i.desc ? 1 : 0}" data-name="${esc(i.name)}"><input type="checkbox" class="bck"${i.ok ? ' checked' : ' disabled'}><div class="bnm"><span class="bdot" style="background:${i.color}"></span>${esc(i.name)} <small>${i.km.toFixed(1).replace('.', ',')} km · ${i.ok ? i.nn + ' ' + gpsOffT('notes', 'notes') : gpsOffT('roadbook non généré', 'roadbook not generated')}</small></div><select class="bmode"${i.ok ? '' : ' disabled'}>${mOpt(mode0)}</select><select class="breg"${i.ok ? '' : ' disabled'}>${rOpt(reg0)}</select></div>`; }).join('');
  const m = openModal(gpsOffT('Exporter les traces en lot', 'Export tracks in batch'),
    `<div style="font-size:13px;color:#6b6558;margin-bottom:8px">${gpsOffT('Un GPX par trace, dans un seul fichier .zip.', 'One GPX per track, in a single .zip file.')}</div>
    <div class="bglob"><span>${gpsOffT('Appliquer à toutes', 'Apply to all')}</span><select id="bgMode">${mOpt(mode0)}</select><select id="bgReg">${rOpt(reg0)}</select></div>
    <div class="brow bh"><span></span><span>${gpsOffT('Trace', 'Track')}</span><span>${gpsOffT('Mode d’export', 'Export mode')}</span><span>${gpsOffT('Règlement particulier', 'Special regulations')}</span></div>${rows}
    <label style="display:flex;gap:8px;align-items:center;margin-top:8px;font-size:13px"><input type="checkbox" id="bNum" checked> ${gpsOffT('Numéroter les fichiers (01, 02…) pour garder l’ordre de la liste', 'Number the files (01, 02…) to keep the list order')}</label><div class="xns" id="bNs" style="display:none"></div><div id="bCount" style="font-size:12px;color:#6b6558;margin-top:8px"></div>`,
    [{ label: gpsOffT('Annuler', 'Cancel') }, { label: gpsOffT('Exporter', 'Export'), cls: 'primary', onClick: mm => {
      const items = [...mm.querySelectorAll('.brow[data-id]')].filter(r => r.querySelector('.bck').checked).map(r => ({ id: r.dataset.id, mode: r.querySelector('.bmode').value, reg: rall.find(p => p.id === r.querySelector('.breg').value) || null }));
      if (!items.length) { toast(gpsOffT('Coche au moins une trace.', 'Tick at least one track.'), 'err'); return; }
      runExportAll(items, mm.querySelector('#bNum').checked);
    } }], { noEsc: false });
  const upd = () => {
    const sel = [...m.querySelectorAll('.brow[data-id]')].filter(r => r.querySelector('.bck').checked), warn = [];
    for (const r of sel) { const w = []; if (r.querySelector('.bmode').value === 'proj') w.push(gpsOffT('le projet', 'the project')); if (r.querySelector('.breg').value) w.push(gpsOffT('un règlement particulier', 'special regulations')); if (r.dataset.desc === '1') w.push(gpsOffT('des descriptions de waypoint', 'waypoint descriptions')); if (w.length) warn.push('<b>' + esc(r.dataset.name) + '</b> (' + w.join(', ') + ')'); }
    const b = m.querySelector('#bNs'); b.style.display = warn.length ? '' : 'none';
    b.innerHTML = warn.length ? '⚠ ' + gpsOffT('<b>Hors standard OpenRally GPX</b> : ' + warn.join(' ; ') + '. Lisible seulement par ton lecteur de roadbook.', '<b>Not standard OpenRally GPX</b>: ' + warn.join('; ') + '. Only your roadbook reader can read it.') : '';
    m.querySelector('#bCount').textContent = gpsOffT(sel.length + ' fichier(s) seront exportés.', sel.length + ' file(s) will be exported.');
  };
  m.querySelector('#bgMode').onchange = e => { m.querySelectorAll('.bmode:not([disabled])').forEach(x => x.value = e.target.value); upd(); };
  m.querySelector('#bgReg').onchange = e => { m.querySelectorAll('.breg:not([disabled])').forEach(x => x.value = e.target.value); upd(); };
  m.querySelectorAll('.brow select, .brow input').forEach(x => x.onchange = upd); upd();
}
async function runExportAll(items, num) {
  const back = S.trId, files = [], skipped = [], used = new Set();
  const m = openModal(gpsOffT('Export en lot', 'Batch export'), `<div id="pTxt"></div><div class="prog"><div id="pBar"></div></div>`, [], { noEsc: true });
  try {
    for (let k = 0; k < items.length; k++) {
      if (S.trId !== items[k].id) trSwitch(items[k].id, true);
      const t = m.querySelector('#pTxt'); if (t) t.textContent = `${k + 1} / ${items.length} : ${S.name}`;
      if (!T || !S.notes.length) { skipped.push(S.name); continue; }
      const gpx = await buildGPX((i, n) => { const b = m.querySelector('#pBar'); if (b) b.style.width = Math.round(100 * (k + i / n) / items.length) + '%'; }, items[k].mode, { reg: items[k].reg });
      let nm = (num ? String(k + 1).padStart(2, '0') + ' - ' : '') + fileName('.gpx'), q = 2; while (used.has(nm)) nm = fileName('').replace(/$/, ' (' + (q++) + ').gpx'); used.add(nm);
      files.push({ name: nm, text: gpx });
    }
  } catch (e) { console.error(e); closeModal(); if (S.trId !== back) trSwitch(back, true); $('#rbName').value = S.name; renderAll(); renderTrack(); openModal('Export impossible', esc(e.message || e), [{ label: 'OK', cls: 'primary' }]); return; }
  if (S.trId !== back) trSwitch(back, true);
  $('#rbName').value = S.name; renderAll(); renderTrack(); closeModal();
  if (!files.length) { toast(gpsOffT('Aucune trace avec un roadbook généré.', 'No track has a generated roadbook.'), 'err'); return; }
  const url = URL.createObjectURL(zipStore(files)), a = document.createElement('a'); a.href = url; a.download = 'roadbooks-' + new Date().toISOString().slice(0, 10) + '.zip'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
  toast(gpsOffT(`${files.length} GPX exportés dans un fichier .zip` + (skipped.length ? ` (sans roadbook : ${skipped.join(', ')})` : '') + '.', `${files.length} GPX exported in one .zip file` + (skipped.length ? ` (no roadbook: ${skipped.join(', ')})` : '') + '.'), 'ok');
}

/* Glisser une ligne de la liste « Traces » pour changer l'ordre (souris : toute la ligne ; tactile : la poignée ⠿) */
(() => {
  let st = null;
  const rowsEl = () => [...document.querySelectorAll('#trPanel .trr')];
  const dropIdx = y => { const r = rowsEl(); for (let i = 0; i < r.length; i++) { const b = r[i].getBoundingClientRect(); if (y < b.top + b.height / 2) return i; } return r.length; };
  const clear = () => document.querySelectorAll('#trPanel .trr').forEach(r => r.classList.remove('drag', 'dropb', 'dropa'));
  document.addEventListener('pointerdown', e => {
    const row = e.target.closest && e.target.closest('#trPanel .trr'); if (!row || e.target.closest('.trx') || (e.button || 0) !== 0) return;
    if (e.pointerType !== 'mouse' && !e.target.closest('.trg')) return;
    st = { id: row.dataset.id, y: e.clientY, on: false, pid: e.pointerId, row };
    if (e.target.closest('.trg')) e.preventDefault();
  });
  document.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.pid) return;
    if (!st.on) { if (Math.abs(e.clientY - st.y) < 5) return; st.on = true; st.row.classList.add('drag'); try { document.getElementById('trPanel').setPointerCapture(e.pointerId); } catch (_) { } }
    const d = dropIdx(e.clientY), r = rowsEl(); r.forEach(x => x.classList.remove('dropb', 'dropa'));
    if (d < r.length) r[d].classList.add('dropb'); else r[r.length - 1].classList.add('dropa');
    st.to = d;
  });
  const end = e => {
    if (!st || (e && e.pointerId !== st.pid)) return;
    const s0 = st; st = null; clear();
    if (!s0.on) return;
    trDragged = true; setTimeout(() => { trDragged = false; }, 50);
    const rs = trRows(), from = rs.findIndex(t => t.id === s0.id); let to = s0.to; if (to == null || from < 0) return;
    if (to > from) to--; trReorder(from, to);
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
})();

/* ============================================================
   12k. Plusieurs traces (roadbooks) côte à côte
   S = la trace active (celle dont le roadbook est à droite). Les autres sont rangées dans OTH :
   chacune est un instantané complet (comme un fichier projet), dessiné en couleur sur la carte.
   Un clic sur une trace de la carte (ou sur sa ligne dans la liste) l'active.
   ============================================================ */
const TR_COLORS = ['#e4572e', '#1d4ed8', '#16a34a', '#c026d3', '#d97706', '#0891b2', '#be123c', '#4d7c0f'];
let OTH = [];      // traces inactives : { id, snap } ; l'ordre de la liste est fixe : la trace active garde sa place (trPos)
let trPos = 0;
const MT = { name: '' };      // multitrace : un groupe de traces (celles dont `mt` est vrai) qui forment un seul roadbook à branches ; un seul groupe par projet
const trIsMt = t => t.cur ? !!S.mt : !!(t.snap && t.snap.mt);
function mtInfo(id) {      // rang de la trace dans la multitrace et nombre de traces du groupe ; null si elle n'en fait pas partie
  const m = trRows().filter(trIsMt), i = m.findIndex(t => t.id === id); return i < 0 ? null : { rank: i + 1, count: m.length, name: MT.name };
}
const mtLabel = () => { const i = mtInfo(S.trId); return i ? gpsOffT('⑂ Multitrace ' + i.rank + '/' + i.count, '⑂ Multitrace ' + i.rank + '/' + i.count) : ''; };     // place de la trace active dans la liste complète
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
function trNew() {      // « ＋ Nouvelle trace » : la trace en cours est rangée, une trace vide devient active et le mode dessin s'ouvre
  if (drawing) setDrawing(false);
  if (!(S.ll.length > 1 || S.notes.length)) { setDrawing(true); return; }
  trAdd(); HIST.length = 0;
  S.mt = false; S.stages = []; S.ele = null; S.marks = []; renderMarks(); candLayer.clearLayers();
  S.name = gpsOffT('Trace ', 'Track ') + (OTH.length + 1); S.desc = ''; S.dataSrc = ''; S.dataSrcN = ''; S.src = ''; S.ctrl = []; S.segs = []; S.notes = []; S.stale = false; S.sel = null;
  $('#rbName').value = S.name; setTrack([], true); renderAll(); renderTrack(); setDirty(true); save(); setDrawing(true);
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
    for (const mk of t.snap.marks || []) {      // POI des autres traces : estompés, sous ceux de la trace active ; un clic active leur trace
      const ic = markIcon(mk.icon);
      L.marker([mk.lat, mk.lon], { keyboard: false, opacity: 0.6, zIndexOffset: -1000, icon: L.divIcon({ className: 'mkpin', html: `<span>${ic[1]}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] }) })
        .bindTooltip(`<b>${esc(mk.name || ic[2])}</b>${mk.desc ? '<br>' + esc(mk.desc).replace(/\n/g, '<br>') : ''}<br><i>${esc(t.snap.name || '')}</i>`).on('click', () => trSwitch(t.id)).addTo(trLayer);
    }
  }
  let p = document.getElementById('trPanel');
  if (!OTH.length && !(S.ll && S.ll.length > 1)) { if (p) p.remove(); return; }
  if (!p) { p = document.createElement('div'); p.id = 'trPanel'; document.getElementById('mapwrap').appendChild(p); L.DomEvent.disableClickPropagation(p); L.DomEvent.disableScrollPropagation(p); }
  const row = (id, color, name, km, cur) => { const mi = mtInfo(id); return `<div class="trr${cur ? ' cur' : ''}${mi ? ' mt' : ''}" data-id="${id}"><b class="trg" title="${esc(gpsOffT('Glisser pour changer l’ordre', 'Drag to reorder'))}">⠿</b><i style="background:${color}"></i><span class="trn" title="${esc(name)}">${esc(name || '—')}</span>${mi ? `<em class="trm" title="${esc(gpsOffT('Multitrace', 'Multitrace') + ' « ' + (MT.name || '') + ' »')}">⑂ ${mi.rank}/${mi.count}</em>` : ''}<small>${km.toFixed(1).replace('.', ',')} km</small><b class="trx" data-id="${id}" title="${esc(gpsOffT('Retirer cette trace', 'Remove this track'))}">✕</b></div>`; };
  p.innerHTML = `<div class="trh">${esc(gpsOffT('Traces', 'Tracks'))} <small>${OTH.length + 1}</small><b class="trnew" title="${esc(gpsOffT('Dessiner une nouvelle trace', 'Draw a new track'))}">＋ ${esc(gpsOffT('Nouvelle trace', 'New track'))}</b>${OTH.length ? `<b class="trmt" title="${esc(gpsOffT('Relier des traces en multitrace', 'Group tracks as a multitrace'))}">⑂ ${esc(gpsOffT('Multitrace…', 'Multitrace…'))}</b>` : ''}</div>${MT.name && trRows().some(trIsMt) ? `<div class="trmn">⑂ ${esc(MT.name)}</div>` : ''}` + trRows().map(t => t.cur ? row(t.id, S.color || TR_COLORS[0], S.name, trKm(S), true) : row(t.id, t.snap.color || '#888', t.snap.name, trKm(t.snap), false)).join('');
}
function mtDialog() {      // choisir les traces qui forment la multitrace et son nom
  const rs = trRows(), nm = (t) => t.cur ? S.name : t.snap.name;
  const body = `<label class="fld">${gpsOffT('Nom de la multitrace', 'Multitrace name')}<input id="mtName" value="${esc(MT.name || S.name)}"></label><div style="margin-top:8px;font-size:13px;color:#6b6558">${gpsOffT('Traces qui en font partie (ordre de la liste = rang) :', 'Tracks that belong to it (list order = rank):')}</div>` +
    rs.map(t => `<label style="display:flex;gap:8px;align-items:center;padding:3px 0"><input type="checkbox" class="mtck" data-id="${t.id}"${trIsMt(t) ? ' checked' : ''}><span class="bdot" style="background:${t.cur ? S.color : t.snap.color}"></span>${esc(nm(t) || '—')}</label>`).join('');
  openModal(gpsOffT('Multitrace', 'Multitrace'), body, [{ label: gpsOffT('Annuler', 'Cancel') }, { label: gpsOffT('Valider', 'OK'), cls: 'primary', onClick: mm => {
    const on = new Set([...mm.querySelectorAll('.mtck')].filter(c => c.checked).map(c => c.dataset.id));
    MT.name = (mm.querySelector('#mtName').value || '').trim() || S.name;
    S.mt = on.has(S.trId); OTH.forEach(t => { t.snap.mt = on.has(t.id) ? 1 : 0; });
    if (on.size < 2) { S.mt = false; OTH.forEach(t => { t.snap.mt = 0; }); toast(gpsOffT('Une multitrace demande au moins 2 traces : groupe retiré.', 'A multitrace needs at least 2 tracks: group removed.')); }
    renderTrack(); renderInfo(); setDirty(true); save();
  } }]);
}
let trDragged = false;
document.addEventListener('click', e => {
  if (trDragged && e.target.closest && e.target.closest('#trPanel')) { e.stopPropagation(); return; }
  if (e.target.closest && e.target.closest('#trPanel .trnew')) { e.stopPropagation(); trNew(); return; }
  if (e.target.closest && e.target.closest('#trPanel .trmt')) { e.stopPropagation(); mtDialog(); return; }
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
  const rows = rs.map(t => { const i = info(t); return `<div class="brow" data-id="${t.id}" data-desc="${i.desc ? 1 : 0}" data-name="${esc(i.name)}"><input type="checkbox" class="bck"${i.ok ? ' checked' : ' disabled'}><div class="bnm"><span class="bdot" style="background:${i.color}"></span>${esc(i.name)}${trIsMt(t) ? ' <em class="trm">⑂ ' + mtInfo(t.id).rank + '/' + mtInfo(t.id).count + '</em>' : ''} <small>${i.km.toFixed(1).replace('.', ',')} km · ${i.ok ? i.nn + ' ' + gpsOffT('notes', 'notes') : gpsOffT('roadbook non généré', 'roadbook not generated')}</small></div><select class="bmode"${i.ok ? '' : ' disabled'}>${mOpt(mode0)}</select><select class="breg"${i.ok ? '' : ' disabled'}>${rOpt(reg0)}</select></div>`; }).join('');
  const m = openModal(gpsOffT('Exporter les traces en lot', 'Export tracks in batch'),
    `<div style="font-size:13px;color:#6b6558;margin-bottom:8px">${gpsOffT('Un GPX par trace, dans un seul fichier .zip.', 'One GPX per track, in a single .zip file.')}</div>
    <div class="bglob"><span>${gpsOffT('Appliquer à toutes', 'Apply to all')}</span><select id="bgMode">${mOpt(mode0)}</select><select id="bgReg">${rOpt(reg0)}</select></div>
    <div class="brow bh"><span></span><span>${gpsOffT('Trace', 'Track')}</span><span>${gpsOffT('Mode d’export', 'Export mode')}</span><span>${gpsOffT('Règlement particulier', 'Special regulations')}</span></div>${rows}
    ${rs.filter(trIsMt).length > 1 ? `<label style="display:flex;gap:8px;align-items:center;margin-top:8px;font-size:13px"><input type="checkbox" id="bMT" checked><span><b>⑂ ${gpsOffT('Multitrace', 'Multitrace')} « ${esc(MT.name)} »</b> : ${gpsOffT('regrouper ses traces cochées en un seul GPX', 'merge its ticked tracks into one GPX')}</span></label>` : ''}
    <label style="display:flex;gap:8px;align-items:center;margin-top:8px;font-size:13px"><input type="checkbox" id="bNum" checked> ${gpsOffT('Numéroter les fichiers (01, 02…) pour garder l’ordre de la liste', 'Number the files (01, 02…) to keep the list order')}</label><div class="xns" id="bNs" style="display:none"></div><div id="bCount" style="font-size:12px;color:#6b6558;margin-top:8px"></div>`,
    [{ label: gpsOffT('Annuler', 'Cancel') }, { label: gpsOffT('Exporter', 'Export'), cls: 'primary', onClick: mm => {
      const items = [...mm.querySelectorAll('.brow[data-id]')].filter(r => r.querySelector('.bck').checked).map(r => ({ id: r.dataset.id, mode: r.querySelector('.bmode').value, reg: rall.find(p => p.id === r.querySelector('.breg').value) || null }));
      if (!items.length) { toast(gpsOffT('Coche au moins une trace.', 'Tick at least one track.'), 'err'); return; }
      runExportAll(items, mm.querySelector('#bNum').checked, !!(mm.querySelector('#bMT') && mm.querySelector('#bMT').checked));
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
async function runExportAll(items, num, grp) {
  const back = S.trId, files = [], skipped = [], used = new Set();
  const m = openModal(gpsOffT('Export en lot', 'Batch export'), `<div id="pTxt"></div><div class="prog"><div id="pBar"></div></div>`, [], { noEsc: true });
  try {
    for (let k = 0; k < items.length; k++) {
      if (grp && trIsMt(trRows().find(x => x.id === items[k].id))) {
        if (items.findIndex(x => trIsMt(trRows().find(y => y.id === x.id))) !== k) continue;      // fusionnée à la place du premier membre
        const ids = items.filter(x => trIsMt(trRows().find(y => y.id === x.id))).map(x => x.id);
        if (ids.length > 1) {
          const gpx = await buildMultiGPX(ids, items[k].mode, { reg: items[k].reg }, f => { const b = m.querySelector('#pBar'); if (b) b.style.width = Math.round(100 * (k + f) / items.length) + '%'; });
          let nm = (num ? String(k + 1).padStart(2, '0') + ' - ' : '') + (MT.name || 'multitrace').replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 70) + ' (multitrace).gpx'; used.add(nm); files.push({ name: nm, text: gpx }); continue;
        }
      }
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

/* ---------- Export d'une multitrace : un seul GPX, une <trk> par trace, chaque waypoint rattaché à sa trace ---------- */
async function buildMultiGPX(ids, mode, opts, onProg) {      // ids = traces de la multitrace, dans l'ordre de la liste
  const back = S.trId, parts = []; opts = { ...(opts || {}) };
  try {
    for (let k = 0; k < ids.length; k++) {
      if (S.trId !== ids[k]) trSwitch(ids[k], true);
      const o = { ...opts, allTraces: k === 0 };
      parts.push({ name: S.name, gpx: await buildGPX((i, n) => onProg && onProg((k + i / n) / ids.length), k === 0 ? mode : (mode === 'proj' ? 'full' : mode), o) });
    }
  } finally { if (S.trId !== back) trSwitch(back, true); }
  const brTag = i => `<rbgen:branch>${i + 1}</rbgen:branch>`;
  const tagWpt = (w, i) => /<\/extensions>\s*<\/wpt>/.test(w) ? w.replace(/<\/extensions>(\s*<\/wpt>)/, brTag(i) + '</extensions>$1') : w.replace(/<\/wpt>/, `<extensions>${brTag(i)}</extensions></wpt>`);
  const wpts = [], trks = [];
  parts.forEach((p, i) => {
    (p.gpx.match(/<wpt[\s\S]*?<\/wpt>/g) || []).forEach(w => wpts.push(tagWpt(w, i)));
    (p.gpx.match(/<trk>[\s\S]*?<\/trk>/g) || []).forEach(t => trks.push(t.replace(/(<\/name>\s*)(<trkseg>)/, `$1<extensions><rbgen:branch index="${i + 1}" name="${xmlEsc(p.name)}"/></extensions>\n    $2`)));
  });
  let g = parts[0].gpx;
  g = g.replace(/<wpt[\s\S]*<\/wpt>/, '@@WPTS@@').replace(/<trk>[\s\S]*<\/trk>/, '@@TRKS@@');
  if (!g.includes('@@WPTS@@')) g = g.replace(/(<\/metadata>)/, '$1\n@@WPTS@@');
  if (!g.includes('@@TRKS@@')) g = g.replace('</gpx>', '@@TRKS@@\n</gpx>');
  g = g.replace('@@WPTS@@', () => wpts.join('\n')).replace('@@TRKS@@', () => trks.join('\n'));
  g = g.replace(/<\/metadata>/, `  <extensions><rbgen:multitrace name="${xmlEsc(MT.name || '')}" count="${ids.length}"/></extensions>\n  </metadata>`);
  return g;
}
async function runExportMulti(mode, opts) {
  const ids = trRows().filter(trIsMt).map(t => t.id);
  const m = openModal(gpsOffT('Export de la multitrace', 'Multitrace export'), `<div id="pTxt">${esc(MT.name)}</div><div class="prog"><div id="pBar"></div></div>`, [], { noEsc: true });
  try {
    const gpx = await buildMultiGPX(ids, mode, opts, f => { const b = m.querySelector('#pBar'); if (b) b.style.width = Math.round(100 * f) + '%'; });
    closeModal(); download((MT.name || 'multitrace').replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 80) + '.gpx', gpx, 'application/gpx+xml');
    toast(gpsOffT(`Multitrace « ${MT.name} » exportée : ${ids.length} traces dans un seul GPX.`, `Multitrace “${MT.name}” exported: ${ids.length} tracks in one GPX.`), 'ok');
  } catch (e) { closeModal(); console.error(e); $('#rbName').value = S.name; renderAll(); renderTrack(); openModal('Export impossible', esc(e.message || e), [{ label: 'OK', cls: 'primary' }]); return; }
  $('#rbName').value = S.name; renderAll(); renderTrack();
}

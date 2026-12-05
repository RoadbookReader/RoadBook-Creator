/* ============================================================
   12k. Plusieurs traces (roadbooks) côte à côte
   S = la trace active (celle dont le roadbook est à droite). Les autres sont rangées dans OTH :
   chacune est un instantané complet (comme un fichier projet), dessiné en couleur sur la carte.
   Un clic sur une trace de la carte (ou sur sa ligne dans la liste) l'active.
   ============================================================ */
const TR_COLORS = ['#e4572e', '#1d4ed8', '#16a34a', '#c026d3', '#d97706', '#0891b2', '#be123c', '#4d7c0f'];
let OTH = [];      // traces inactives : { id, snap }
const trLayer = L.layerGroup().addTo(map);
const trUsed = () => [S.color, ...OTH.map(t => t.snap.color)].filter(Boolean);
function trNextColor() { const u = trUsed(); return TR_COLORS.find(c => !u.includes(c)) || TR_COLORS[u.length % TR_COLORS.length]; }
function trSnap() { const o = JSON.parse(JSON.stringify(snapshot())); return o; }
function trAdd() {      // avant de charger un fichier : la trace en cours (si elle existe) est rangée, le fichier devient la trace active
  if (!(S.ll.length > 1 || S.notes.length)) { S.color = S.color || TR_COLORS[0]; return; }
  if (!S.color) S.color = TR_COLORS[0];
  OTH.push({ id: 't' + Date.now().toString(36) + OTH.length, snap: trSnap() });
  S.color = trNextColor();
}
function trSwitch(id) {
  const i = OTH.findIndex(t => t.id === id); if (i < 0) return;
  if (drawing) setDrawing(false);
  const target = OTH[i].snap; OTH[i] = { id, snap: trSnap() };
  const g0 = G; restore(target, true); if (g0 && !G) G = g0;
  $('#rbName').value = S.name; $('#routeMode').value = S.routeMode; HIST.length = 0;
  renderAll(); renderTrack(true); setDirty(true);
}
function trRemove(id) {
  if (id === 'cur') {      // on retire la trace active : la première des autres devient active
    if (!OTH.length) return; const first = OTH[0]; OTH.shift();
    const g0 = G; restore(first.snap, true); if (g0 && !G) G = g0;
    $('#rbName').value = S.name; HIST.length = 0; renderAll(); renderTrack(true);
  } else OTH = OTH.filter(t => t.id !== id);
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
  const row = (id, color, name, km, cur) => `<div class="trr${cur ? ' cur' : ''}" data-id="${id}"><i style="background:${color}"></i><span class="trn" title="${esc(name)}">${esc(name || '—')}</span><small>${km.toFixed(1).replace('.', ',')} km</small><b class="trx" data-id="${id}" title="${esc(gpsOffT('Retirer cette trace', 'Remove this track'))}">✕</b></div>`;
  p.innerHTML = `<div class="trh">${esc(gpsOffT('Traces', 'Tracks'))} <small>${OTH.length + 1}</small></div>` + row('cur', S.color || TR_COLORS[0], S.name, trKm(S), true) + OTH.map(t => row(t.id, t.snap.color || '#888', t.snap.name, trKm(t.snap), false)).join('');
}
document.addEventListener('click', e => {
  const x = e.target.closest && e.target.closest('#trPanel .trx');
  if (x) { e.stopPropagation(); const id = x.dataset.id; ask(gpsOffT('Retirer cette trace ?', 'Remove this track?'), gpsOffT('La trace et son roadbook seront retirés de l’ensemble (pense à enregistrer ou exporter avant).', 'The track and its roadbook will be removed (save or export first).'), gpsOffT('Retirer', 'Remove'), () => trRemove(id)); return; }
  const r = e.target.closest && e.target.closest('#trPanel .trr');
  if (r && r.dataset.id !== 'cur') trSwitch(r.dataset.id);
});

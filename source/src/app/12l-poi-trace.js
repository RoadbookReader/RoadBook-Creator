/* ---- POI ajoutés automatiquement le long de la trace (OpenStreetMap) : types et distance en mètres au choix ----
   Les POI ajoutés ainsi portent auto:true : une nouvelle recherche sur la même trace les remplace ; ceux posés ou modifiés à la main ne sont jamais touchés. */
const POI_SHELTER = '["amenity"="shelter"]["shelter_type"!="public_transport"]';      // les abribus ne sont pas des abris
const POI_TYPES = [      // id, icône (MARK_ICONS), libellé, filtres Overpass, nom si OpenStreetMap n'en donne pas (fr, en ; vide = nom de l'icône)
  ['fuel', 'fuel', 'Carburant', ['["amenity"="fuel"]']],
  ['water', 'water', 'Eau potable', ['["amenity"="drinking_water"]']],
  ['spring', 'water', 'Sources (potabilité non garantie)', ['["natural"="spring"]'], ['Source (potabilité non garantie)', 'Spring (may not be drinkable)']],
  ['refuge', 'refuge', 'Refuges, abris', ['["tourism"="alpine_hut"]', '["tourism"="wilderness_hut"]', POI_SHELTER]],
  ['food', 'food', 'Restaurants, cafés', ['["amenity"="restaurant"]', '["amenity"="cafe"]', '["amenity"="fast_food"]']],
  ['bed', 'bed', 'Hébergement, camping', ['["tourism"="hotel"]', '["tourism"="guest_house"]', '["tourism"="hostel"]', '["tourism"="camp_site"]', '["tourism"="caravan_site"]'], ['Hébergement', 'Lodging']],
  ['shop', 'shop', 'Magasins (supermarché, boulangerie…)', ['["shop"="supermarket"]', '["shop"="convenience"]', '["shop"="bakery"]']],
  ['health', 'health', 'Santé (pharmacie, hôpital)', ['["amenity"="pharmacy"]', '["amenity"="hospital"]', '["amenity"="clinic"]']],
  ['wc', 'wc', 'Toilettes', ['["amenity"="toilets"]']],
  ['parking', 'parking', 'Parkings', ['["amenity"="parking"]']],
  ['view', 'view', 'Points de vue', ['["tourism"="viewpoint"]']]];
const POI_MAX = 1500, POI_DMIN = 10, POI_DMAX = 5000;
const poiPrefs = () => { try { return JSON.parse(localStorage.getItem('rbgen.poi')) || {}; } catch (_) { return {}; } };
const poiMatch = (tags, f) => [...f.matchAll(/\["([^"]+)"(!?=)"([^"]*)"\]/g)].every(([, k, op, v]) => (op === '=' ? tags[k] === v : tags[k] !== v));
// distance (m) d'un point à la trace et distance parcourue (m) à cet endroit
function poiTrackDist(ll) {
  const k1 = 111195, cum = [0];
  for (let i = 1; i < ll.length; i++) cum.push(cum[i - 1] + haversine(ll[i - 1], ll[i]));
  return (lat, lon) => {
    const kx = Math.cos(lat * D2R) * 111195; let best = Infinity, s = 0;
    for (let i = 1; i < ll.length; i++) {
      const ax = (ll[i - 1][1] - lon) * kx, ay = (ll[i - 1][0] - lat) * k1, dx = (ll[i][1] - ll[i - 1][1]) * kx, dy = (ll[i][0] - ll[i - 1][0]) * k1, q = dx * dx + dy * dy;
      const t = q ? clamp(-(ax * dx + ay * dy) / q, 0, 1) : 0, x = ax + t * dx, y = ay + t * dy, v = x * x + y * y;
      if (v < best) { best = v; s = cum[i - 1] + t * (cum[i] - cum[i - 1]); }
    }
    return { d: Math.sqrt(best), s };
  };
}
async function poiSearch(ll, ids, R, prog, isCancelled) {      // → [{lat, lon, type, icon, name, desc, s, d}], dans l'ordre de la trace
  const tol = Math.max(5, Math.min(50, R / 10)), pts = simplifyLL(ll, tol).map(i => ll[i]), CH = 70, found = new Map();
  const filt = ids.flatMap(id => { const t = POI_TYPES.find(x => x[0] === id); return t ? t[3].map(f => [t, f]) : []; });
  const tot = Math.max(1, Math.ceil((pts.length - 1) / (CH - 1)));
  for (let a = 0, n = 0; a < pts.length - 1; a += CH - 1, n++) {
    if (isCancelled()) throw new Error('annulé');
    prog(n / tot);
    const ar = `(around:${Math.ceil(R + tol)},${pts.slice(a, a + CH).map(p => p[0].toFixed(5) + ',' + p[1].toFixed(5)).join(',')})`;
    const j = await overpass(`[out:json][timeout:60];(${filt.map(([, f]) => 'nwr' + f + ar + ';').join('')});out center tags;`, isCancelled, 0);
    for (const e of j.elements || []) {
      const c = e.lat != null ? e : e.center, t = e.tags || {}, key = e.type + e.id; if (!c || found.has(key) || /^(private|no)$/.test(t.access || '')) continue;
      const hit = filt.find(([, f]) => poiMatch(t, f)); if (hit) found.set(key, { lat: c.lat, lon: c.lon, ty: hit[0], tags: t });
    }
  }
  const dist = poiTrackDist(ll), out = [];
  for (const p of found.values()) {
    const { d, s } = dist(p.lat, p.lon); if (d > R) continue;
    const dn = p.ty[4], t = p.tags;
    out.push({ lat: p.lat, lon: p.lon, type: p.ty[0], icon: p.ty[1], d, s, name: t.name || t.brand || (dn ? gpsOffT(dn[0], dn[1]) : ''), desc: t.description || '' });
  }
  return out.sort((a, b) => a.s - b.s);
}
// traces concernées : la trace sélectionnée seule, ou toutes celles qui sont chargées (chacune garde ses propres POI)
function poiTracks(all) { return trRows().filter(t => t.cur || all).map(t => t.cur ? S : t.snap).filter(o => o.ll && o.ll.length > 1); }
const poiAutoCount = os => os.reduce((n, o) => n + (o.marks || []).filter(m => m.auto).length, 0);
function poiAutoClear(os) { const n = poiAutoCount(os); for (const o of os) o.marks = (o.marks || []).filter(m => !m.auto); return n; }
function poiTraceDialog() {
  const nTr = poiTracks(true).length;
  if (!nTr) { toast('Charge ou dessine d’abord une trace.', 'err'); return; }
  const pr = poiPrefs(), on = new Set(pr.types || ['fuel', 'water', 'refuge']), hasCur = poiTracks(false).length > 0; let busy = false, stop = false;
  const all0 = nTr > 1 && (pr.all || !hasCur);
  const m = openModal('POI le long de la trace', `<p class="help" style="margin-top:0">Ajoute tout seul les lieux d’OpenStreetMap situés près de ta trace (France et ailleurs).</p>
    ${nTr > 1 ? `<div id="poiScope" style="margin-bottom:12px"><label style="display:block"><input type="radio" name="poiSc" value="cur" ${all0 ? '' : 'checked'} ${hasCur ? '' : 'disabled'}> <span>${esc(gpsOffT('Trace sélectionnée seulement', 'Selected track only'))} (${esc(S.name || '—')})</span></label><label style="display:block"><input type="radio" name="poiSc" value="all" ${all0 ? 'checked' : ''}> <span>${gpsOffT(`Toutes les traces chargées (${nTr})`, `All loaded tracks (${nTr})`)}</span></label></div>` : ''}
    <div id="poiTypes" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:4px 12px">${POI_TYPES.map(t => `<label><input type="checkbox" value="${t[0]}" ${on.has(t[0]) ? 'checked' : ''}> ${markIcon(t[1])[1]} <span>${t[2]}</span></label>`).join('')}</div>
    <label style="display:block;margin-top:12px"><span>Distance maximale de la trace (mètres)</span> <input type="number" id="poiR" min="${POI_DMIN}" max="${POI_DMAX}" step="10" value="${pr.r || 500}" style="width:90px"></label>
    <p class="help">Une nouvelle recherche remplace les POI ajoutés automatiquement. Ceux que tu as posés ou modifiés à la main restent.</p>
    <div id="poiRes" style="min-height:20px"></div>`,
    [{ label: '–', cls: 'poiDel', onClick: () => { stop = true; const n = poiAutoClear(poiTracks(isAll())); renderMarks(); trRender(); save(); toast(gpsOffT(`${n} POI retiré${n > 1 ? 's' : ''}.`, `${n} POI${n > 1 ? 's' : ''} removed.`), 'ok'); } },
      'sp', { label: 'Annuler', onClick: () => { stop = true; } }, { label: '➕ Ajouter automatiquement', cls: 'primary', keep: true, onClick: (_, b) => go(b) }], { onCancel: () => { stop = true; } });
  const isAll = () => { const r = m.querySelector('input[name=poiSc]:checked'); return !!r && r.value === 'all'; };
  const upd = () => { const b = m.querySelector('.poiDel'), n = poiAutoCount(poiTracks(isAll())); b.style.display = n ? '' : 'none'; b.textContent = n > 1 ? gpsOffT(`Retirer les ${n} automatiques`, `Remove the ${n} automatic ones`) : gpsOffT('Retirer le POI automatique', 'Remove the automatic POI'); };
  m.querySelectorAll('input[name=poiSc]').forEach(x => { x.onchange = upd; }); upd();
  const info = (t, err) => { const el = m.querySelector('#poiRes'); if (el) { el.textContent = t; el.style.color = err ? '#b00' : ''; } };
  async function go(btn) {
    if (busy) return;
    const types = [...m.querySelectorAll('#poiTypes input:checked')].map(i => i.value), R = Math.round(+m.querySelector('#poiR').value), all = isAll();
    if (!types.length) { info('Coche au moins un type.', true); return; }
    if (!(R >= POI_DMIN && R <= POI_DMAX)) { info(gpsOffT(`Distance : entre ${POI_DMIN} et ${POI_DMAX} m.`, `Distance: between ${POI_DMIN} and ${POI_DMAX} m.`), true); return; }
    try { localStorage.setItem('rbgen.poi', JSON.stringify({ types, r: R, all: nTr > 1 ? all : pr.all })); } catch (_) { }
    busy = true; btn.disabled = true; m.querySelectorAll('input[name=poiSc]').forEach(x => { x.disabled = true; });
    const os = poiTracks(all), sigs = () => poiTracks(all).map(o => trackSig(o.ll)).join('|'), sig = sigs(), max = Math.floor(POI_MAX / os.length);
    try {
      const found = []; let cut = false;      // on cherche d'abord pour toutes les traces : si une recherche échoue ou est annulée, rien n'est changé
      for (let k = 0; k < os.length; k++) {
        const res = await poiSearch(os[k].ll, types, R, f => info(gpsOffT('Recherche… ', 'Searching… ') + (os.length > 1 ? gpsOffT(`trace ${k + 1} / ${os.length}, `, `track ${k + 1} / ${os.length}, `) : '') + Math.round(f * 100) + ' %'), () => stop);
        if (stop || sig !== sigs()) return;
        if (res.length > max) cut = true;
        found.push(res.slice(0, max));
      }
      if (!found.some(x => x.length)) { info('Aucun POI trouvé à cette distance.', true); return; }      // on garde les précédents
      const by = {}, t0 = Date.now(); let n = 0, nt = 0;
      os.forEach((o, k) => {
        poiAutoClear([o]);
        const have = new Set(o.marks.map(x => x.lat.toFixed(4) + ',' + x.lon.toFixed(4) + x.icon)), n0 = n;
        for (const p of found[k]) {
          if (have.has(p.lat.toFixed(4) + ',' + p.lon.toFixed(4) + p.icon)) continue;      // déjà posé à la main
          const at = gpsOffT(`à ${Math.round(p.d)} m de la trace, km ${kmFr(p.s)}`, `${Math.round(p.d)} m from the track, km ${km(p.s)}`);
          o.marks.push({ id: t0 + n, lat: p.lat, lon: p.lon, icon: p.icon, name: p.name, desc: (p.desc ? p.desc + '\n' : '') + at, auto: true }); n++; by[p.icon] = (by[p.icon] || 0) + 1;
        }
        if (n > n0) nt++;
      });
      renderMarks(); trRender(); save(); modalOpts = null; closeModal();
      toast(gpsOffT(`${n} POI ajouté${n > 1 ? 's' : ''}`, `${n} POI${n > 1 ? 's' : ''} added`) + (os.length > 1 ? gpsOffT(` sur ${nt} trace${nt > 1 ? 's' : ''}`, ` on ${nt} track${nt > 1 ? 's' : ''}`) : '') + (n ? ' : ' + Object.keys(by).map(k => markIcon(k)[1] + ' ' + by[k]).join(' · ') : '') + (cut ? gpsOffT(` (limité aux ${max} premiers${os.length > 1 ? ' par trace' : ''})`, ` (limited to the first ${max}${os.length > 1 ? ' per track' : ''})`) : ''), 'ok');
    } catch (e) { if (!stop) info(gpsOffT('Recherche impossible : ', 'Search failed: ') + (failReason(e) || e.message), true); }
    finally { busy = false; btn.disabled = false; m.querySelectorAll('input[name=poiSc]').forEach(x => { x.disabled = x.value === 'cur' && !hasCur; }); }
  }
}

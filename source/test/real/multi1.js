const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 800 }, locale: 'fr-FR', acceptDownloads: true }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/^(?!file).*/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', '..', 'dist', 'generateur-roadbook.html')); await p.evaluate(() => localStorage.clear()); await p.reload();
  const g = fs.readFileSync(path.join(__dirname, 'andorra.gpx'), 'utf8');
  const pts = [...g.matchAll(/<trkpt[^>]*\/>|<trkpt[\s\S]*?<\/trkpt>/g)].map(m => m[0]);
  const shift = (t, d) => t.replace(/lat="([\d.]+)"/g, (m, v) => `lat="${(+v + d).toFixed(6)}"`);
  const trk = (n, d) => `<trk><name>${n}</name><trkseg>${shift(pts.join(''), d)}</trkseg></trk>`;
  const wpt = (lat, lon, n) => `<wpt lat="${lat}" lon="${lon}"><name>${n}</name></wpt>`;
  const multi = `<?xml version="1.0"?><gpx version="1.1" creator="x" xmlns="http://www.topografix.com/GPX/1/1">${trk('Branche A', 0)}${trk('Branche B', 0.02)}${trk('Branche C', 0.04)}</gpx>`;
  p.evaluate(t => { window.__rb.loadText(t, 'Mon_Rallye.gpx'); }, multi); await p.waitForTimeout(1200);
  console.log('fenêtre :', (await p.innerText('#modal')).replace(/\n/g, ' ').slice(0, 160));
  await p.click('#modal button.primary'); await p.waitForTimeout(1500);
  const names = () => p.evaluate(() => [...document.querySelectorAll('#trPanel .trr')].map(x => x.querySelector('.trn').textContent + ' ' + (x.querySelector('.trm') ? x.querySelector('.trm').textContent : '-') + (x.classList.contains('cur') ? '*' : '')).join(' | '));
  console.log('liste :', await names(), '| en-tête :', await p.innerText('#sumMt'), '| groupe :', await p.innerText('.trmn'));
  // un waypoint par trace
  for (let i = 0; i < 3; i++) { await p.click(`#trPanel .trr >> nth=${i}`); await p.waitForTimeout(500); await p.evaluate(i => { const R = window.__rb; R.S.notes = [{ id: 1, s: 500, lat: R.S.ll[3][0], lon: R.S.ll[3][1], text: 'n' + i, kind: 'info', wp: { type: 'wpv', name: 'W' + i }, tulip: null }]; R.renderAll(); }, i); }
  await p.click('#bExport'); await p.waitForTimeout(600);
  console.log('listes règlement :', await p.locator('#modal select').count(), '(attendu : 1)');
  console.log('case multitrace :', await p.locator('#xMT').count(), '| avert :', (await p.innerText('#xNs')).replace(/\n/g, ' ').slice(0, 120));
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#modal button.primary')]);
  console.log('fichier :', dl.suggestedFilename()); await dl.saveAs('/tmp/multi.gpx');
  await p.screenshot({ path: '/tmp/multi.png' });
  // réimport du GPX exporté
  const out = fs.readFileSync('/tmp/multi.gpx', 'utf8');
  await p.click('text=Nouveau roadbook').catch(() => { }); 
  console.log('erreurs', errs.join('|') || 0); await b.close(); })();

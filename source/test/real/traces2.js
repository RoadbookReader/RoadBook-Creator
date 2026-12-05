const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 800 }, locale: 'fr-FR', acceptDownloads: true }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/^(?!file).*/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', '..', 'dist', 'generateur-roadbook.html')); await p.evaluate(() => localStorage.clear()); await p.reload();
  const g = fs.readFileSync(path.join(__dirname, 'andorra.gpx'), 'utf8');
  const shift = (t, d) => t.replace(/lat="([\d.]+)"/g, (m, v) => `lat="${(+v + d).toFixed(6)}"`);
  const load = async (t, n) => { p.evaluate(([t, n]) => window.__rb.loadText(t, n), [t, n]); await p.waitForTimeout(900); };
  await load(g, 'A_Premiere.gpx'); await load(shift(g, 0.02), 'B_Deuxieme.gpx'); await load(shift(g, 0.04), 'C_Troisieme.gpx');
  const names = () => p.evaluate(() => [...document.querySelectorAll('#trPanel .trr')].map(x => x.querySelector('.trn').textContent + (x.classList.contains('cur') ? '*' : '')).join(' | '));
  console.log('départ  :', await names());
  for (const i of [0, 2, 1]) { await p.click(`#trPanel .trr >> nth=${i}`); await p.waitForTimeout(500); console.log('clic', i, ':', await names()); }
  await p.click('#trPanel .trr >> nth=2 >> .tru'); await p.waitForTimeout(300); await p.click('#trPanel .trr >> nth=1 >> .tru'); await p.waitForTimeout(300); console.log('monter x2 :', await names()); await p.waitForTimeout(1200);
  await p.reload(); await p.waitForTimeout(1200); console.log('rechargé:', await names());
  // roadbook minimal sur chaque trace : une note
  for (let i = 0; i < 3; i++) { await p.click(`#trPanel .trr >> nth=${i}`); await p.waitForTimeout(400); await p.evaluate(() => { const R = window.__rb; if (!R.S.notes.length) { R.S.notes = [{ id: 1, s: 500, lat: R.S.ll[3][0], lon: R.S.ll[3][1], text: 'n', kind: 'info', wp: { type: 'wpv' }, tulip: null }]; R.renderAll(); } }); }
  await p.click('#bExport'); await p.waitForTimeout(600);
  console.log('case lot :', await p.locator('#xAll').count());
  await p.check('#xAll'); await p.click('#modal button.primary'); await p.waitForTimeout(700);
  console.log('lignes :', await p.locator('.brow[data-id]').count());
  await p.selectOption('.brow[data-id] >> nth=1 >> .bmode', 'proj'); await p.selectOption('.brow[data-id] >> nth=1 >> .breg', { index: 1 }); await p.selectOption('.brow[data-id] >> nth=2 >> .bmode', 'orient');
  console.log('avert :', (await p.innerText('#bNs')).replace(/\n/g, ' ').slice(0, 200)); console.log('compte :', await p.innerText('#bCount'));
  await p.screenshot({ path: '/tmp/lot.png' });
  await p.uncheck('.brow[data-id] >> nth=0 >> .bck');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#modal button.primary')]);
  await dl.saveAs('/tmp/lot.zip'); console.log('fichier :', dl.suggestedFilename());
  await p.waitForTimeout(800); console.log('après export :', await names());
  console.log('erreurs', errs.join('|') || 0); await b.close(); })();

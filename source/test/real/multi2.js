const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1300, height: 800 }, locale: 'fr-FR' })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/^(?!file).*/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', '..', 'dist', 'generateur-roadbook.html')); await p.evaluate(() => localStorage.clear()); await p.reload();
  p.evaluate(t => { window.__rb.loadText(t, 'Mon_Rallye.gpx'); }, fs.readFileSync('/tmp/multi.gpx', 'utf8')); await p.waitForTimeout(1500);
  console.log('fenêtre :', (await p.innerText('#modal')).replace(/\n/g, ' ').slice(0, 90));
  await p.click('#modal button.primary'); await p.waitForTimeout(1500);
  const r = [];
  for (let i = 0; i < 3; i++) { await p.click(`#trPanel .trr >> nth=${i}`); await p.waitForTimeout(500); r.push(await p.evaluate(() => { const R = window.__rb; return R.S.name + ' : ' + R.S.notes.map(n => n.wp && n.wp.name + '@' + Math.round(n.s)).join(',') + ' mt=' + R.S.mt; })); }
  console.log(r.join('\n'));
  await p.reload(); await p.waitForTimeout(1200);
  console.log('rechargé :', await p.evaluate(() => [...document.querySelectorAll('#trPanel .trm')].map(x => x.textContent).join(' ')), '|', await p.innerText('.trmn'));
  console.log('erreurs', errs.join('|') || 0); await b.close(); })();

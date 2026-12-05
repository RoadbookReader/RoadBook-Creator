const { chromium } = require('playwright'); const path = require('path');
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1300, height: 800 }, locale: 'fr-FR' })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/^(?!file).*/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', '..', 'dist', 'generateur-roadbook.html')); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
  console.log('panneau au départ :', await p.locator('#trPanel').count());
  // dessiner 2 traces à la main (clics sur la carte)
  const draw = async (y) => { await p.click('#bDraw'); await p.waitForTimeout(300); for (const x of [400, 520, 640, 760]) { await p.mouse.click(x, y); await p.waitForTimeout(250); } await p.click('#bDrawEnd'); await p.waitForTimeout(500); };
  await draw(300);
  console.log('panneau après 1 trace :', await p.locator('#trPanel').count(), '| bouton nouvelle :', await p.locator('#trPanel .trnew').count(), '| multitrace btn :', await p.locator('#trPanel .trmt').count());
  await p.click('#trPanel .trnew'); await p.waitForTimeout(500);
  console.log('dessin actif :', await p.evaluate(() => document.querySelector('#bDraw').classList.contains('on')));
  for (const x of [400, 520, 640, 760]) { await p.mouse.click(x, 450); await p.waitForTimeout(250); } await p.click('#bDrawEnd'); await p.waitForTimeout(500);
  await p.click('#trPanel .trnew'); await p.waitForTimeout(500);
  for (const x of [400, 520, 640, 760]) { await p.mouse.click(x, 560); await p.waitForTimeout(250); } await p.click('#bDrawEnd'); await p.waitForTimeout(500);
  console.log('traces :', await p.evaluate(() => [...document.querySelectorAll('#trPanel .trr')].map(x => x.querySelector('.trn').textContent + ' ' + x.querySelector('small').textContent).join(' | ')));
  await p.click('#trPanel .trmt'); await p.waitForTimeout(400); await p.locator('.mtck').nth(0).check(); await p.locator('.mtck').nth(1).check(); await p.click('#modal button.primary'); await p.waitForTimeout(500);
  console.log('badges :', await p.evaluate(() => [...document.querySelectorAll('#trPanel .trr')].map(x => (x.querySelector('.trm') || { textContent: '-' }).textContent).join(' ')));
  await p.screenshot({ path: '/tmp/multi4.png' });
  console.log('erreurs', errs.join('|') || 0); await b.close(); })();

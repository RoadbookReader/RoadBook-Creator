/* ---------- Case de description du roadbook : importer un PDF (une image par page) ou des images ---------- */
const BRIEF_MAX = 30, BRIEF_W = 1240;      // pages gardées au plus ; largeur d'une page (px, soit environ 150 dpi en A4)
async function briefPdf(file, w) {
  let pdfjs;
  try { pdfjs = await import(new URL('./pdfjs/pdf.min.mjs', location.href).href); }
  catch (e) { throw new Error(gpsOffT('L’import de PDF n’est disponible que dans la Web App (en ligne), pas dans le fichier local.', 'PDF import is only available in the Web App (online), not in the local file.')); }
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdfjs/pdf.worker.min.mjs', location.href).href;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise, out = [], n = Math.min(doc.numPages, BRIEF_MAX);
  for (let i = 1; i <= n; i++) {
    const pg = await doc.getPage(i), v1 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: (w || BRIEF_W) / v1.width }), c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: x, viewport: vp }).promise; out.push(c.toDataURL('image/jpeg', 0.82));
  }
  if (doc.numPages > n) toast(gpsOffT('PDF de ' + doc.numPages + ' pages : seules les ' + n + ' premières sont gardées.', 'PDF of ' + doc.numPages + ' pages: only the first ' + n + ' are kept.'), 'err');
  return out;
}
async function briefAdd(files) {
  S.descImgs = S.descImgs || []; toast(gpsOffT('Import en cours…', 'Importing…'));
  try {
    for (const f of files) {
      if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) S.descImgs.push(...await briefPdf(f));
      else if (/^image\//.test(f.type)) S.descImgs.push(await wbImage(f, BRIEF_W));
    }
    save(); renderAll(); toast(gpsOffT(S.descImgs.length + ' page(s) dans la case de description.', S.descImgs.length + ' page(s) in the description box.'), 'ok');
  } catch (e) { console.error(e); toast(e.message || String(e), 'err'); }
}
const briefMb = () => (Math.round((S.descImgs || []).reduce((a, u) => a + u.length, 0) / 1048576 * 10) / 10).toString().replace('.', ',');
function briefXml() {      // pages de renseignements : une image par page, dans l'ordre (hors standard, lues par ton lecteur)
  const im = (S.descImgs || []).map(u => /^data:([^;]+);base64,(.*)$/.exec(u || '')).filter(Boolean);
  return im.length ? '\n      <rbgen:briefing>' + im.map(m => `\n        <rbgen:img mime="${m[1]}">${m[2]}</rbgen:img>`).join('') + '\n      </rbgen:briefing>' : '';
}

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

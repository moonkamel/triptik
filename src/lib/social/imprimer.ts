// Lettres en PDF, et dossier complet prêt à imprimer. Tout se passe dans le navigateur.
import type { PDFDocument, PDFFont } from 'pdf-lib';
import { ecrivable } from './cerfa';

export function lignes(texte: string, large: number, mesure: (t: string) => number): string[] {
  return texte.split('\n').flatMap((p) => {
    const r: string[] = []; let l = '';
    for (const mot of p.split(' ')) { const x = l ? `${l} ${mot}` : mot; if (l && mesure(x) > large) { r.push(l); l = mot; } else l = x; }
    return [...r, l];
  });
}
async function ajouterLettre(doc: PDFDocument, police: PDFFont, texte: string) {
  const T = 11, H = 15.5, M = 62; let page = doc.addPage([595.28, 841.89]), y = 841.89 - M;
  for (const l of lignes(texte.split('\n').map((x) => ecrivable(x, police)).join('\n'), 595.28 - 2 * M, (t) => police.widthOfTextAtSize(t, T))) {
    if (y < M) { page = doc.addPage([595.28, 841.89]); y = 841.89 - M; }
    if (l) page.drawText(l, { x: M, y, size: T, font: police }); y -= H;
  }
}
export async function lettrePdf(texte: string): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts } = await import('pdf-lib'), doc = await PDFDocument.create();
  await ajouterLettre(doc, await doc.embedFont(StandardFonts.Helvetica), texte); return doc.save();
}
/** Lettre puis formulaires, en un seul fichier à imprimer. Le contenu des cases est dessiné dans la page : il s'imprime partout. */
export async function assembler(lettre: string | null, formulaires: Uint8Array[]): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, PDFName, PDFDict, PDFStream, PDFArray, PDFNumber, PDFString, PDFHexString, pushGraphicsState, concatTransformationMatrix, drawObject, popGraphicsState } = await import('pdf-lib'), doc = await PDFDocument.create();
  if (lettre) await ajouterLettre(doc, await doc.embedFont(StandardFonts.Helvetica), lettre);
  for (const f of formulaires) {
    const source = await PDFDocument.load(f);
    source.getPages().forEach((page) => {
      const cx = source.context, liste = page.node.Annots(); if (!liste) return;
      for (let i = 0; i < liste.size(); i++) {
        const a = cx.lookupMaybe(liste.get(i), PDFDict); if (!a || a.lookupMaybe(PDFName.of('Subtype'), PDFName)?.asString() !== '/Widget') continue;
        if ((a.lookupMaybe(PDFName.of('F'), PDFNumber)?.asNumber() ?? 0) & 2) continue; // champ caché
        // Listes à choix jamais choisies (« Masculin », « CDI ») : on laisse la place vide pour le stylo.
        const de = (k: string) => a.lookup(PDFName.of(k)) ?? a.lookupMaybe(PDFName.of('Parent'), PDFDict)?.lookup(PDFName.of(k)), v = de('V');
        if (String(de('FT')) === '/Ch' && !(v instanceof PDFString || v instanceof PDFHexString ? ['F', 'M'].includes(v.decodeText()) : false)) continue;
        const ap = a.lookupMaybe(PDFName.of('AP'), PDFDict); if (!ap) continue;
        let ref = ap.get(PDFName.of('N')), n = cx.lookup(ref);
        if (n instanceof PDFDict && !(n instanceof PDFStream)) { const etat = a.lookupMaybe(PDFName.of('AS'), PDFName); if (!etat) continue; ref = n.get(etat); n = cx.lookup(ref); }
        if (!(n instanceof PDFStream) || !ref) continue;
        const r = a.lookupMaybe(PDFName.of('Rect'), PDFArray)?.asRectangle(), b = n.dict.lookupMaybe(PDFName.of('BBox'), PDFArray)?.asRectangle(); if (!r || !b || !b.width || !b.height) continue;
        if (!n.dict.has(PDFName.of('Subtype'))) n.dict.set(PDFName.of('Subtype'), PDFName.of('Form'));
        const nom = page.node.newXObject('Champ', ref as Parameters<typeof page.node.newXObject>[1]), ex = r.width / b.width, ey = r.height / b.height;
        page.pushOperators(pushGraphicsState(), concatTransformationMatrix(ex, 0, 0, ey, r.x - b.x * ex, r.y - b.y * ey), drawObject(nom), popGraphicsState());
      }
      page.node.delete(PDFName.of('Annots'));
    });
    for (const p of await doc.copyPages(source, source.getPageIndices())) doc.addPage(p);
  }
  return doc.save();
}

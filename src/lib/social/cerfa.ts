// Préremplissage des formulaires officiels, dans le navigateur. Rien n'est envoyé ni enregistré.
import type { PDFFont } from 'pdf-lib';
export interface Infos { nom: string; prenom: string; telephone: string; email: string; naissance: string; numero: string; voie: string; complement: string; codePostal: string; commune: string }
type Champ = (i: Infos) => string;
const jma: Champ = (i) => i.naissance.split('-').reverse().join(''), tel: Champ = (i) => { const c = i.telephone.replace(/\D/g, ''); return c.startsWith('33') && c.length === 11 ? '0' + c.slice(2) : c.length === 10 && c[0] === '0' ? c : ''; };
const rue: Champ = (i) => [i.complement, `${i.numero} ${i.voie}`.trim()].filter(Boolean).join(', '), avant: Champ = (i) => i.email.split('@')[0], apres: Champ = (i) => i.email.split('@')[1] ?? '';
const np: Champ = (i) => `${i.nom} ${i.prenom}`;
/** Noms exacts des champs dans les PDF officiels, fautes comprises. */
export const CHAMPS: Record<string, Record<string, Champ>> = {
  '12504': { 'Vos noms et prénoms': np, 'Votre Date naissance': jma, ADRESS: rue, CP: (i) => i.codePostal, Commune: (i) => i.commune },
  '15763': { 'N ET P': np, NAISS: jma, AD: rue, CP: (i) => i.codePostal, COMMUNE: (i) => i.commune, TEL: tel },
  '14069': { '2. Nom de naissance': (i) => i.nom, '2. Prenom(s)': (i) => i.prenom, '2. Date de naissance': jma, '2. telephone portable': tel, '2. Courrier electronique 1': avant, '2. Courrier electronique 2': apres,
    '2. Adresse du logement Numéro': (i) => i.numero, '2. Adresse du logement Voie': (i) => i.voie, '2. Adresse du logement Complement': (i) => i.complement, '2. Adresse du logement Code postal': (i) => i.codePostal, '2. Adresse du logement Commune': (i) => i.commune },
  '15036': { '1. Nom de naissance': (i) => i.nom, '1. Prenom(s)': (i) => i.prenom, '1. Date de naissance': jma, '1. Téléphone portable': tel, '1. Adresse électronique personnel 1/2': avant, '1. Adresse électronique personnel 2/2': apres,
    '3.1 Numéro': (i) => i.numero, '3.1 Voie': (i) => i.voie, "3.1 Complément d'adresse": (i) => i.complement, '3. Code postal 1': (i) => i.codePostal, '3.1 Commune': (i) => i.commune },
  '15037': { '1. Nom de naissance': (i) => i.nom, '1. Prénom(s)': (i) => i.prenom, '1. Date naissance': jma, '1. Tel port': tel, '1. Adresse elec 1-2': avant, '1. Adresse elec 2-2': apres,
    '2. numéro': (i) => i.numero, '2. Voie': (i) => [i.voie, i.complement].filter(Boolean).join(', '), '1. Code postal': (i) => i.codePostal, '2. Localité': (i) => i.commune },
};
/** La police des formulaires ne connaît pas toutes les lettres : on retire l'accent plutôt que d'échouer. */
function ecrivable(t: string, police: PDFFont): string {
  const connus = new Set(police.getCharacterSet()), autres: Record<string, string> = { ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ı: 'i', 'ʼ': "'", '’': "'" };
  return [...t.normalize('NFC')].map((c) => (connus.has(c.codePointAt(0)!) ? c : autres[c] ?? c.normalize('NFD')[0])).filter((c) => connus.has(c.codePointAt(0)!)).join('');
}
export async function remplir(pdf: ArrayBuffer | Uint8Array, numero: string, infos: Infos): Promise<{ pdf: Uint8Array; remplis: number; manques: string[] }> {
  const { PDFDocument, StandardFonts } = await import('pdf-lib'), doc = await PDFDocument.load(pdf), police = await doc.embedFont(StandardFonts.Helvetica), f = doc.getForm(), manques: string[] = [];
  let remplis = 0;
  for (const [nom, val] of Object.entries(CHAMPS[numero] ?? {})) {
    const champ = f.getFieldMaybe(nom); if (!champ) { manques.push(nom); continue; }
    const t = ecrivable(val(infos), police); if (!t) continue;
    const c = f.getTextField(nom), max = c.getMaxLength();
    if (max !== undefined && t.length > max) { manques.push(nom); continue; }
    c.setText(t); if (c.isCombed()) c.setFontSize(10); c.updateAppearances(police); remplis++;
  }
  return { pdf: await doc.save({ updateFieldAppearances: false }), remplis, manques };
}

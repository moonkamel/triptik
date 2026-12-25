// Préremplissage des formulaires officiels, dans le navigateur. Rien n'est envoyé ni enregistré.
import type { PDFFont } from 'pdf-lib';
export interface Infos { civilite: '' | 'F' | 'M'; nom: string; prenom: string; telephone: string; email: string; naissance: string; lieuNaissance: string; paysNaissance: string; nationalite: string; numero: string; voie: string; complement: string; codePostal: string; commune: string }
type Champ = (i: Infos) => string;
const jma: Champ = (i) => i.naissance.split('-').reverse().join(''), tel: Champ = (i) => { const c = i.telephone.replace(/\D/g, ''); return c.startsWith('33') && c.length === 11 ? '0' + c.slice(2) : c.length === 10 && c[0] === '0' ? c : ''; };
const rue: Champ = (i) => [i.complement, `${i.numero} ${i.voie}`.trim()].filter(Boolean).join(', '), avant: Champ = (i) => i.email.split('@')[0], apres: Champ = (i) => i.email.split('@')[1] ?? '';
const barres: Champ = (i) => i.naissance.split('-').reverse().join('/'), ne: Champ = (i) => [i.lieuNaissance, i.paysNaissance].filter(Boolean).join(', '), maj = (f: Champ): Champ => (i) => f(i).toUpperCase();
/** Un chiffre par case : la case n° n. */
const chiffre = (f: Champ, n: number): Champ => (i) => f(i)[n] ?? '';
const np: Champ = (i) => `${i.nom} ${i.prenom}`;
/** Noms exacts des champs dans les PDF officiels, fautes comprises. */
export const CHAMPS: Record<string, Record<string, Champ>> = {
  '12504': { 'Vos noms et prénoms': np, 'Votre Date naissance': jma, ADRESS: rue, CP: (i) => i.codePostal, Commune: (i) => i.commune },
  '15763': { 'N ET P': np, NAISS: jma, 'LIEU NAISS': ne, AD: rue, CP: (i) => i.codePostal, COMMUNE: (i) => i.commune, TEL: tel },
  '14069': { '2. Nom de naissance': (i) => i.nom, '2. Prenom(s)': (i) => i.prenom, '2. Date de naissance': jma, '2. telephone portable': tel, '2. Courrier electronique 1': avant, '2. Courrier electronique 2': apres,
    '2. Adresse du logement Numéro': (i) => i.numero, '2. Adresse du logement Voie': (i) => i.voie, '2. Adresse du logement Complement': (i) => i.complement, '2. Adresse du logement Code postal': (i) => i.codePostal, '2. Adresse du logement Commune': (i) => i.commune },
  '15036': { '1. Nom de naissance': (i) => i.nom, '1. Prenom(s)': (i) => i.prenom, '1. Date de naissance': jma, '1. Téléphone portable': tel, '1. Adresse électronique personnel 1/2': avant, '1. Adresse électronique personnel 2/2': apres,
    '3.1 Numéro': (i) => i.numero, '3.1 Voie': (i) => i.voie, "3.1 Complément d'adresse": (i) => i.complement, '3. Code postal 1': (i) => i.codePostal, '3.1 Commune': (i) => i.commune },
  '15037': { '1. Nom de naissance': (i) => i.nom, '1. Prénom(s)': (i) => i.prenom, '1. Date naissance': jma, '1. Tel port': tel, '1. Adresse elec 1-2': avant, '1. Adresse elec 2-2': apres,
    '2. numéro': (i) => i.numero, '2. Voie': (i) => [i.voie, i.complement].filter(Boolean).join(', '), '1. Code postal': (i) => i.codePostal, '2. Localité': (i) => i.commune },
  '12485': { nom: maj((i) => i.nom), 'prénom': maj((i) => i.prenom), 'nom ben': maj((i) => i.nom), 'prénom ben': maj((i) => i.prenom), ...Object.fromEntries(['j1', 'j2', 'm1', 'm2', 'an1', 'an2', 'an3', 'an4'].map((c, n) => [c, chiffre(jma, n)])),
    adresse1: maj((i) => `${i.numero} ${i.voie}`.trim()), adresse2: maj((i) => i.complement), adresse3: maj((i) => `${i.codePostal} ${i.commune}`.trim()) },
  '12753': { 'Adresse actuelle': rue, 'Code postal': (i) => i.codePostal, Ville: (i) => i.commune, 'Téléphone': tel, 'Adresse mail1': avant, 'Adresse mail2': apres, 'Nom de naissance': (i) => i.nom, 'Prénom(s)': (i) => i.prenom, 'Date de naissance': barres, 'Nationalité': (i) => i.nationalite, 'Ville de naissance': (i) => i.lieuNaissance, 'Pays de naissance': (i) => i.paysNaissance },
};
/** Case « Madame » ou « Monsieur », ou liste à choix. */
const CIVILITES: Record<string, { F: string; M: string } | { liste: string }> = { '14069': { F: '2. Coordonées_Mme', M: '2. Coordonées_M' }, '15036': { F: 'Case à cocher 8', M: 'Case à cocher 9' }, '15037': { F: 'Case à cocher 20', M: 'Case à cocher 21' }, '12753': { liste: 'Sexe postulant' } };
/** Formulaires sans cases électroniques : on écrit à l'endroit prévu. x et y en points depuis le haut à gauche ; « cases » : une position par caractère. */
interface Trait { page: number; x: number; y: number; val: Champ; large?: number; cases?: number[] }
const si = (c: 'F' | 'M'): Champ => (i) => (i.civilite === c ? 'X' : ''), jj: Champ = (i) => jma(i).slice(0, 2), mm: Champ = (i) => jma(i).slice(2, 4), aaaa: Champ = (i) => jma(i).slice(4), pas = (de: number, n: number, p: number) => Array.from({ length: n }, (_, k) => de + k * p);
const t = (page: number, x: number, y: number, val: Champ, large?: number): Trait => ({ page, x, y, val, large }), c = (page: number, y: number, val: Champ, cases: number[]): Trait => ({ page, x: cases[0], y, val, cases });
export const ECRITS: Record<string, Trait[]> = {
  '16029': [t(1, 37.7, 121.5, si('F')), t(1, 108.4, 121.5, si('M')), t(1, 82, 141.5, (i) => i.nom, 470), t(1, 93, 161.7, (i) => i.prenom, 460), t(1, 126.5, 181.8, jj), t(1, 147.5, 181.8, mm), t(1, 167.5, 181.8, aaaa), t(1, 301, 181.8, ne, 255), t(1, 142, 282.4, tel), t(1, 80.5, 302.5, (i) => i.email, 470)],
  '16146': [t(1, 47.8, 681, si('F')), t(1, 119.4, 681, si('M')), t(1, 238, 697, (i) => i.nom, 340), t(1, 116, 733, (i) => i.prenom, 460), t(1, 180, 750, jj), t(1, 222, 750, mm), t(1, 259, 750, aaaa), t(1, 328, 750, ne, 250), t(1, 133, 768.5, (i) => i.nationalite, 445),
    t(3, 118, 58.5, (i) => `${i.numero} ${i.voie}`.trim(), 460), t(3, 161, 77, (i) => i.complement, 420), c(3, 98.5, (i) => i.codePostal, [118.6, 133, 147.2, 161.3, 175.2]), t(3, 107, 116, (i) => i.commune, 470), c(3, 155, tel, [162.4, 176.5, 202.4, 216.5, 242.5, 256.5, 282.5, 296.5, 323, 337]), t(3, 96, 170, avant, 194), t(3, 304, 170, apres, 274)],
  '11423': [t(1, 49, 228.8, si('M')), t(1, 142.6, 228.8, si('F')), t(1, 158, 245.5, (i) => i.nom, 142), t(1, 173, 279.5, (i) => i.prenom, 127), c(1, 311.8, jma, [150.7, 165.7, 183.2, 197.8, 214.3, 229, 243.6, 258.4]), t(1, 119, 330.5, (i) => i.lieuNaissance, 104), t(1, 150, 347.5, (i) => (/^france$/i.test(i.paysNaissance.trim()) ? '' : i.paysNaissance), 150),
    t(1, 140, 583.5, rue, 435), c(1, 598.6, (i) => i.codePostal, [104.7, 119.6, 134.5, 149.4, 164.2]), t(1, 229, 600.5, (i) => i.commune, 146), t(1, 427, 617.5, tel), t(1, 102, 634.5, avant, 192), t(1, 308, 634.5, apres, 268)],
  '11436': [t(1, 36.5, 324, si('M')), t(1, 99.8, 324, si('F')), c(1, 340.8, maj((i) => i.nom), pas(125.5, 22, 19.63)), c(1, 365.2, maj((i) => i.prenom), pas(126.3, 22, 19.6)), t(1, 122.5, 382.6, jj), t(1, 151, 382.6, mm), t(1, 182, 382.6, aaaa), t(1, 406, 382.6, (i) => i.lieuNaissance, 148), t(1, 120, 399.8, (i) => i.paysNaissance, 172), t(1, 356, 399.8, (i) => i.nationalite, 198),
    t(2, 80, 223.8, (i) => i.numero, 66), t(2, 223, 223.8, (i) => i.voie, 330), t(2, 95, 241, (i) => i.codePostal), t(2, 233, 241, (i) => i.commune, 320), t(2, 40, 292.5, (i) => i.complement, 510), t(2, 174, 749.8, tel), t(2, 189, 767, maj((i) => i.email), 365)],
};
export const estRemplissable = (n: string) => n in CHAMPS || n in ECRITS;
export const INFOS_VIDES: Infos = { civilite: '', nom: '', prenom: '', telephone: '', email: '', naissance: '', lieuNaissance: '', paysNaissance: '', nationalite: '', numero: '', voie: '', complement: '', codePostal: '', commune: '' };
/** La police des formulaires ne connaît pas toutes les lettres : on retire l'accent plutôt que d'échouer. */
export function ecrivable(t: string, police: PDFFont): string {
  const connus = new Set(police.getCharacterSet()), autres: Record<string, string> = { ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ı: 'i', 'ʼ': "'", '’': "'" };
  return [...t.normalize('NFC')].map((c) => (connus.has(c.codePointAt(0)!) ? c : autres[c] ?? c.normalize('NFD')[0])).filter((c) => connus.has(c.codePointAt(0)!)).join('');
}
/** « aJour » faux : l'administration a changé le formulaire. On n'écrit alors rien à une place qui a pu bouger. */
export async function remplir(pdf: ArrayBuffer | Uint8Array, numero: string, infos: Infos, aJour = true): Promise<{ pdf: Uint8Array; remplis: number; manques: string[] }> {
  const { PDFDocument, StandardFonts } = await import('pdf-lib'), doc = await PDFDocument.load(pdf), police = await doc.embedFont(StandardFonts.Helvetica), manques: string[] = [];
  let remplis = 0;
  if (numero in ECRITS) {
    if (!aJour) return { pdf: new Uint8Array(pdf), remplis, manques: ['version'] };
    for (const { page, x, y, val, large, cases } of ECRITS[numero]) {
      const texte = ecrivable(val(infos), police); if (!texte) continue;
      const p = doc.getPage(page - 1), b = p.getMediaBox(), bas = b.y + b.height - y;
      if (cases) { if (texte.length > cases.length) manques.push(texte); [...texte].slice(0, cases.length).forEach((l, k) => p.drawText(l, { x: b.x + cases[k] - police.widthOfTextAtSize(l, 9) / 2, y: bas, size: 9, font: police })); }
      else { const l = police.widthOfTextAtSize(texte, 10), taille = large && l > large ? Math.max(5, (10 * large) / l) : 10; if (large && police.widthOfTextAtSize(texte, taille) > large + 1) manques.push(texte); p.drawText(texte, { x: b.x + x, y: bas, size: taille, font: police }); }
      remplis++;
    }
    return { pdf: await doc.save(), remplis, manques };
  }
  const f = doc.getForm(), civ = CIVILITES[numero];
  if (civ && infos.civilite) try { if ('liste' in civ) { const l = f.getDropdown(civ.liste); l.select(infos.civilite); l.updateAppearances(police); } else f.getCheckBox(civ[infos.civilite]).check(); remplis++; } catch { manques.push('civilité'); }
  for (const [nom, val] of Object.entries(CHAMPS[numero] ?? {})) {
    const champ = f.getFieldMaybe(nom); if (!champ) { manques.push(nom); continue; }
    const texte = ecrivable(val(infos), police); if (!texte) continue;
    const c = f.getTextField(nom), max = c.getMaxLength();
    if (max !== undefined && texte.length > max) { manques.push(nom); continue; }
    c.setText(texte); if (c.isCombed()) c.setFontSize(10); c.updateAppearances(police); remplis++;
  }
  return { pdf: await doc.save({ updateFieldAppearances: false }), remplis, manques };
}

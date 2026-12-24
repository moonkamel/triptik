// Lecture du fichier Tally. Tout ce fichier s'exécute dans le navigateur :
// seules les lignes produites par preparerEnvoi() partent vers le serveur.
import Papa from 'papaparse';
import { normaliserTelephone } from './telephone';

export type Champ = 'tally_id' | 'inscrit_le' | 'civilite' | 'nom' | 'prenom' | 'telephone' | 'email' | 'ville'
  | 'structure' | 'corr_nom' | 'corr_prenom' | 'corr_telephone' | 'corr_email' | 'ref_nom' | 'ref_prenom' | 'ref_telephone' | 'ref_email';
export const CHAMPS: { champ: Champ; nom: string; alias: string[]; important?: boolean }[] = [
  { champ: 'tally_id', nom: 'Identifiant Tally', alias: ['submission id', 'id', 'identifiant'] },
  { champ: 'inscrit_le', nom: "Date d'inscription", alias: ['submitted at', 'date d inscription', 'soumis le'] },
  { champ: 'civilite', nom: 'Civilité', alias: ['civilite'] },
  { champ: 'nom', nom: 'Nom', alias: ['nom', 'nom de famille'], important: true },
  { champ: 'prenom', nom: 'Prénom', alias: ['prenom'], important: true },
  { champ: 'telephone', nom: 'Téléphone', alias: ['telephone', 'numero de telephone', 'tel'], important: true },
  { champ: 'email', nom: 'Email', alias: ['email', 'e mail', 'adresse email', 'mail'] },
  { champ: 'ville', nom: 'Ville', alias: ['ville'] },
  { champ: 'structure', nom: 'Structure', alias: ['nom de la structure', 'structure'], important: true },
  { champ: 'corr_nom', nom: 'Nom du correspondant', alias: ['nom du correspondant'], important: true },
  { champ: 'corr_prenom', nom: 'Prénom du correspondant', alias: ['prenom du correspondant'] },
  { champ: 'corr_telephone', nom: 'Téléphone du correspondant', alias: ['telephone du correspondant'] },
  { champ: 'corr_email', nom: 'Email du correspondant', alias: ['email du correspondant'], important: true },
  { champ: 'ref_nom', nom: 'Nom du référent', alias: ['nom du referent'] },
  { champ: 'ref_prenom', nom: 'Prénom du référent', alias: ['prenom du referent'] },
  { champ: 'ref_telephone', nom: 'Téléphone du référent', alias: ['telephone du referent'] },
  { champ: 'ref_email', nom: 'Email du référent', alias: ['email du referent'] },
];
/** Colonnes qui ne quittent jamais l'ordinateur. Certaines servent au contrôle local d'éligibilité. */
const INTERDITES: Record<string, string[]> = {
  adresse: ['adresse postale', 'adresse'], cp: ['code postal'], naissance: ['date de naissance'], nationalite: ['nationalite'],
  statut: ['statut administratif'], ofii: ['cours ofii realises'], statut_autre: ['si autre preciser'], precision: ['merci de preciser'],
  arrivee: ['date d arrivee en france'], personne: ['la personne est'],
  document: ['ajouter le document d identite de la personne orientee', 'document d identite'],
  motifs: ['motifs et objectifs de l orientation'], autre_referent: ['le referent social est il different du correspondant'],
  cp_structure: ['code postal de la structure'], ville_structure: ['ville de la structure'],
};

export const normaliser = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Texte simple : ni caractère de contrôle, ni espace invisible. « - » vaut vide. */
export function nettoyer(s: string | undefined): string {
  const t = (s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  return /^[-–—]+$/.test(t) ? '' : t.slice(0, 200);
}

export interface Fichier { entetes: string[]; lignes: string[][] }
export function lireCsv(texte: string): Fichier {
  const r = Papa.parse<string[]>(texte.replace(/^\ufeff/, ''), { delimiter: '', delimitersToGuess: [',', ';', '\t'], skipEmptyLines: 'greedy' });
  const [entetes = [], ...lignes] = r.data;
  return { entetes: entetes.map((e) => e.trim()), lignes };
}

export type Correspondance = Partial<Record<Champ, number>>;
export interface Colonnes { corr: Correspondance; locales: Record<string, number>; ignorees: string[]; inconnues: string[]; manquantes: Champ[] }
export function associer(entetes: string[], memoire: Partial<Record<string, string>> = {}): Colonnes {
  const n = entetes.map(normaliser), corr: Correspondance = {}, locales: Record<string, number> = {}, pris = new Set<number>();
  for (const [cle, alias] of Object.entries(INTERDITES)) n.forEach((e, i) => { if (alias.includes(e)) { locales[cle] ??= i; pris.add(i); } });
  const ignorees = [...pris].sort((a, b) => a - b).map((i) => entetes[i]);
  for (const { champ, alias } of CHAMPS) {
    // Une colonne interdite ne peut pas être récupérée par la mémoire non plus.
    let i = n.findIndex((e, k) => !pris.has(k) && alias.includes(e));
    if (i < 0 && memoire[champ]) i = n.findIndex((e, k) => !pris.has(k) && e === memoire[champ]);
    if (i >= 0) { corr[champ] = i; pris.add(i); }
  }
  return {
    corr, locales, ignorees, inconnues: entetes.filter((_, i) => !pris.has(i)),
    manquantes: CHAMPS.filter((c) => c.important && corr[c.champ] === undefined).map((c) => c.champ),
  };
}

export function lireDate(s: string): string | null {
  const t = nettoyer(s);
  let m = t.match(/^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d))?/);
  if (m) return valide(m[1], m[2], m[3], m[4], m[5]);
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:,? (\d\d):(\d\d))?/);
  return m ? valide(m[3], m[2].padStart(2, '0'), m[1].padStart(2, '0'), m[4], m[5]) : null;
  function valide(a: string, mo: string, j: string, h = '12', mi = '00') {
    const d = new Date(`${a}-${mo}-${j}T${h}:${mi}:00Z`);
    return !isNaN(d.getTime()) && d.toISOString().startsWith(`${a}-${mo}-${j}`) ? d.toISOString() : null;
  }
}

const UE = ('allemagne allemande allemand autriche autrichienne autrichien belgique belge bulgarie bulgare chypre chypriote croatie croate danemark danoise danois '
  + 'espagne espagnole espagnol estonie estonienne estonien finlande finlandaise finlandais france francaise francais grece grecque grec hongrie hongroise hongrois '
  + 'irlande irlandaise irlandais italie italienne italien lettonie lettone letton lituanie lituanienne lituanien luxembourg luxembourgeoise luxembourgeois malte maltaise maltais '
  + 'neerlandaise neerlandais hollandaise hollandais pologne polonaise polonais portugal portugaise portugais roumanie roumaine roumain slovaquie slovaque '
  + 'slovenie slovene suede suedoise suedois tcheque tchequie').split(' ');

/** Raisons de regarder un dossier. Affichées une fois à l'écran, jamais transmises. */
export function raisonsLocales(l: { naissance?: string; nationalite?: string; statut?: string; aStatut: boolean }, dateRentree: string): string[] {
  const r: string[] = [], n = normaliser(nettoyer(l.nationalite)), s = normaliser(nettoyer(l.statut));
  const d = l.naissance ? lireDate(l.naissance) : null;
  if (d) {
    const majorite = `${Number(d.slice(0, 4)) + 18}${d.slice(4, 10)}`;
    if (majorite > dateRentree) r.push('Mineur(e) à la date de rentrée');
  }
  if (n.split(' ').some((m) => UE.includes(m)) || n.includes('pays bas')) r.push("Nationalité de l'Union européenne");
  if (l.aStatut) {
    if (s === '') r.push('Statut administratif vide');
    else if (/demandeu\w* d asile/.test(s)) r.push("Demandeur d'asile");
    else if (s.includes('protection temporaire')) r.push('Protection temporaire');
    else if (/^autre\b/.test(s)) r.push('Statut « Autre »');
  }
  return r;
}

export interface Personne { structure: string; nom: string; prenom: string; telephone: string; email: string }
export interface LigneEnvoi {
  tally_id: string | null; inscrit_le: string | null; civilite: string; nom: string; prenom: string; telephone: string; email: string; ville: string;
  dossier_a_verifier: boolean; nouvelle_personne?: boolean; prescripteur: Personne | null; referent: Personne | null;
}
export interface Connu { tally_id: string | null; nom: string; prenom: string; telephone: string }
export interface LigneApercu { numero: number; donnees: LigneEnvoi; etat: 'nouveau' | 'connu' | 'doute' | 'vide'; pourquoi: string; raisons: string[]; telephoneIllisible: boolean }

export function analyser(f: Fichier, col: Colonnes, dateRentree: string, existants: Connu[]): LigneApercu[] {
  const vus: Connu[] = [...existants];
  return f.lignes.map((l, i) => {
    const v = (c: Champ) => (col.corr[c] === undefined ? '' : nettoyer(l[col.corr[c]!]));
    const loc = (c: string) => (col.locales[c] === undefined ? undefined : l[col.locales[c]]);
    const tel = normaliserTelephone(v('telephone'));
    const personne = (p: 'corr' | 'ref'): Personne | null => {
      const x = { structure: v('structure'), nom: v(`${p}_nom`), prenom: v(`${p}_prenom`), telephone: normaliserTelephone(v(`${p}_telephone`)) ?? '', email: v(`${p}_email`) };
      return x.nom || x.prenom || x.email || x.telephone || (p === 'corr' && x.structure) ? x : null;
    };
    const raisons = raisonsLocales({ naissance: loc('naissance'), nationalite: loc('nationalite'), statut: loc('statut'), aStatut: col.locales.statut !== undefined }, dateRentree);
    const donnees: LigneEnvoi = {
      tally_id: v('tally_id') || null, inscrit_le: lireDate(v('inscrit_le')), civilite: v('civilite'), nom: v('nom'), prenom: v('prenom'),
      telephone: tel ?? '', email: v('email'), ville: v('ville'), dossier_a_verifier: raisons.length > 0, prescripteur: personne('corr'), referent: personne('ref'),
    };
    const a: LigneApercu = { numero: i + 1, donnees, etat: 'nouveau', pourquoi: '', raisons, telephoneIllisible: tel === null };
    if (!donnees.nom && !donnees.prenom) return { ...a, etat: 'vide', pourquoi: 'Ni nom ni prénom' };
    const memeNom = (k: Connu) => normaliser(k.nom) === normaliser(donnees.nom) && normaliser(k.prenom) === normaliser(donnees.prenom);
    if (donnees.tally_id && vus.some((k) => k.tally_id === donnees.tally_id)) return { ...a, etat: 'connu', pourquoi: 'Même inscription Tally' };
    const parTel = donnees.telephone ? vus.filter((k) => k.telephone === donnees.telephone) : [];
    if (parTel.some(memeNom)) return { ...a, etat: 'connu', pourquoi: 'Même téléphone et même nom' };
    if (parTel.length) a.pourquoi = `Même téléphone que ${parTel[0].prenom} ${parTel[0].nom}`;
    else {
      const m = vus.find(memeNom);
      if (m && m.telephone === donnees.telephone) return { ...a, etat: 'connu', pourquoi: 'Même nom, aucun téléphone' };
      if (m) a.pourquoi = 'Même nom et prénom, téléphone différent';
    }
    if (a.pourquoi) a.etat = 'doute';
    vus.push({ tally_id: donnees.tally_id, nom: donnees.nom, prenom: donnees.prenom, telephone: donnees.telephone });
    return a;
  });
}

/** Ce qui part vers le serveur, et rien d'autre. choix : numéros des doutes confirmés comme nouvelles personnes. */
export function preparerEnvoi(lignes: LigneApercu[], choix: Set<number>): LigneEnvoi[] {
  return lignes.filter((l) => l.etat === 'nouveau' || (l.etat === 'doute' && choix.has(l.numero)))
    .map((l) => ({ ...l.donnees, nouvelle_personne: l.etat === 'doute' }));
}

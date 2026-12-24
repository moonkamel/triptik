import { dateLongue, heure } from './dates';
import { afficherTelephone } from './telephone';
import type { Candidat, Creneau, Evaluation, Prescripteur, Session } from './types';

export const NOMS_VARIABLES: Record<string, string> = {
  prenom: 'le prénom du candidat', nom: 'le nom du candidat', signataire: 'le signataire (Réglages)', prescripteur: 'le nom du prescripteur',
  date_eval: "la date d'évaluation", heure_eval: "l'heure d'évaluation", date_debut: 'la date de début (Réglages)', date_fin: 'la date de fin (Réglages)',
  date_rentree: 'la date de rentrée (Réglages)', heure_rentree: "l'heure de rentrée (Réglages)", adresse: "l'adresse (Réglages)",
  telephone_equipe: "le téléphone de l'équipe (Réglages)", resultat: "le résultat de l'évaluation", liste: 'la liste des personnes',
  date_convocation_si_integre: '',
};
const FACULTATIVES = new Set(['date_convocation_si_integre']);
export type Variables = Record<string, string>;

export const nomPrescripteur = (p: Prescripteur | null | undefined) => (p ? `${p.prenom} ${p.nom}`.trim() || p.structure : '');
export const majuscule = (s: string) => s.toLocaleLowerCase('fr').replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('fr'));

export function variables(s: Session, c: Candidat | null, cr: Creneau | null | undefined, p: Prescripteur | null | undefined, ev?: Evaluation | null, autres: Candidat[] = []): Variables {
  const integre = ev?.decision === 'a11' || ev?.decision === 'a1';
  return {
    prenom: c ? majuscule(c.prenom) : '', nom: c ? majuscule(c.nom) : '', signataire: s.signataire, prescripteur: nomPrescripteur(p),
    date_eval: cr ? dateLongue(cr.debut) : '', heure_eval: cr ? heure(cr.debut) : '',
    date_debut: dateLongue(s.date_debut), date_fin: dateLongue(s.date_fin), date_rentree: dateLongue(s.date_rentree), heure_rentree: s.heure_rentree,
    adresse: s.adresse, telephone_equipe: afficherTelephone(s.telephone_equipe),
    // Jamais le motif d'un refus : seulement la décision.
    resultat: integre ? 'la personne est acceptée' : ev?.decision === 'attente' ? "la personne est sur liste d'attente" : ev?.decision === 'non_retenu' ? 'nous ne pouvons pas proposer de place pour cette session' : '',
    date_convocation_si_integre: integre ? `La rentrée est le ${dateLongue(s.date_rentree)} à ${s.heure_rentree}.` : '',
    liste: autres.map((x) => `- ${majuscule(x.prenom)} ${majuscule(x.nom)}`).join('\n'),
  };
}

export function remplir(corps: string, v: Variables): { texte: string; manque: string[] } {
  const manque = new Set<string>();
  const texte = corps.replace(/\{(\w+)\}/g, (_, k: string) => {
    if (!v[k] && !FACULTATIVES.has(k)) manque.add(NOMS_VARIABLES[k] || `{${k}}`);
    return v[k] ?? '';
  });
  return { texte: texte.replace(/ {2,}/g, ' ').trim(), manque: [...manque] };
}

const GSM = new Set("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà");
const GSM_DOUBLE = new Set('^{}\\[~]|€');
/** Nombre de SMS facturés par l'opérateur. */
export function compterSms(t: string): { caracteres: number; sms: number; special: boolean } {
  let n = 0;
  for (const c of t) {
    if (GSM.has(c)) n++;
    else if (GSM_DOUBLE.has(c)) n += 2;
    else return { caracteres: t.length, sms: t.length <= 70 ? 1 : Math.ceil(t.length / 67), special: true };
  }
  return { caracteres: n, sms: n === 0 ? 0 : n <= 160 ? 1 : Math.ceil(n / 153), special: false };
}
/** Version économique : remplace seulement les lettres qui font grimper le prix. */
export const economiser = (t: string) => [...t].map((c) => (GSM.has(c) || GSM_DOUBLE.has(c) ? c
  : c === '’' ? "'" : c === '«' || c === '»' ? '"' : c === '\u00a0' ? ' ' : c === 'œ' ? 'oe' : c.normalize('NFD').replace(/\p{M}/gu, ''))).join('');

export const lienSms = (tel: string, texte: string) => `sms:${tel}?&body=${encodeURIComponent(texte)}`;
export const lienMail = (email: string, objet: string, texte: string) => `mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(texte.replace(/\n/g, '\r\n'))}`;
export const lienWhatsapp = (tel: string, texte: string) => `https://wa.me/${tel.replace('+', '')}?text=${encodeURIComponent(texte)}`;

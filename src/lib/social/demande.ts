// Une demande, de la préparation à la réponse : où elle en est, ce qu'on joint, à qui, avec quelle lettre. Fonctions pures.
import { jourParis } from '../dates';
import { majuscule } from '../messages';
import { afficherTelephone } from '../telephone';
import { CERFA, CONTACTS, demarche } from './catalogue';
import type { Infos } from './cerfa';
import { LETTRES, type Lettre } from './lettres';
import { ecart } from './journee';
import { etatDemarche } from './parcours';
import { ouverte, type Demarche, type Dossier } from './types';

export const PHASES = { preparer: 'À préparer', prete: 'Prêtes à envoyer', envoyee: 'Envoyées', bloquee: 'Bloquées' } as const;
export type Phase = keyof typeof PHASES;
/** « Prête » : tous les papiers de la liste sont cochés. Rien d'autre n'est deviné. */
export function phase(x: Demarche): Phase { return x.etat === 'deposee' ? 'envoyee' : x.etat === 'bloquee' ? 'bloquee' : etatDemarche(x).papiers.every((p) => p.fait) ? 'prete' : 'preparer'; }
export interface Ligne { x: Demarche; d: Dossier; phase: Phase; manque: string[]; retard: number }
/** Toutes les demandes ouvertes des personnes suivies, la plus pressée d'abord. */
export function demandes(dossiers: Dossier[], demarches: Demarche[], maintenant: Date): Ligne[] {
  const auj = jourParis(maintenant), par = new Map(dossiers.filter((d) => d.statut === 'actif').map((d) => [d.id, d]));
  return demarches.filter((x) => ouverte(x) && par.has(x.dossier_id)).map((x) => ({ x, d: par.get(x.dossier_id)!, phase: phase(x), manque: etatDemarche(x).papiers.filter((p) => !p.fait).map((p) => p.texte), retard: x.echeance ? Math.max(0, ecart(x.echeance, auj)) : 0 }))
    .sort((a, b) => (a.x.echeance ?? '9').localeCompare(b.x.echeance ?? '9') || a.x.cree_le.localeCompare(b.x.cree_le) || a.x.id.localeCompare(b.x.id));
}

/** À qui, et avec quelles lettres. « contact » : adresse de l'annuaire officiel. « service » : adresse à chercher, laissée entre crochets. */
interface Envoi { contact?: string; service?: string; lettres?: string[]; recours?: string }
const ENVOIS: Record<string, Envoi> = {
  rsa: { recours: 'recours-rsa' }, 'prime-activite': { recours: 'recours-amiable' }, 'allocations-familiales': { contact: 'caf', lettres: ['envoi'], recours: 'recours-amiable' },
  'assurance-maladie': { contact: 'cpam', lettres: ['envoi'], recours: 'recours-amiable' }, c2s: { contact: 'cpam', lettres: ['envoi'], recours: 'recours-amiable' },
  'aide-juridictionnelle': { service: "Bureau d'aide juridictionnelle\n[tribunal et adresse]", lettres: ['envoi'] },
  'logement-social': { service: "[mairie ou bailleur qui enregistre la demande, et adresse]", lettres: ['envoi', 'hebergement'] }, 'aide-logement': { lettres: ['attestation-loyer'], recours: 'recours-amiable' },
  dalo: { service: 'Commission de médiation du Nord\n[adresse à vérifier avant envoi]', lettres: ['envoi', 'hebergement'] }, daho: { service: 'Commission de médiation du Nord\n[adresse à vérifier avant envoi]', lettres: ['envoi'] },
  domiciliation: { contact: 'ccas', lettres: ['envoi'] }, visale: {}, fsl: { contact: 'ccas', lettres: ['demande-fsl'] }, impayes: { lettres: ['delai-paiement', 'demande-fsl'] },
  'titre-sejour': { lettres: ['hebergement'], recours: 'recours-prefet' }, 'titre-voyage': { lettres: ['hebergement'], recours: 'recours-prefet' }, regroupement: { contact: 'ofii', lettres: ['envoi'], recours: 'recours-prefet' }, dcem: { recours: 'recours-prefet' },
  'france-travail': { lettres: ['attestation'] }, permis: { lettres: ['hebergement'] },
  'compte-bancaire': { contact: 'bdf', lettres: ['ouverture-compte', 'honneur-compte', 'envoi'] }, surendettement: { contact: 'bdf', lettres: ['lettre-surendettement'] },
};
const lettre = (c: string) => LETTRES.find((l) => l.code === c)!;
/** Tout ce qui sert à cette demande : formulaires, lettres avant l'envoi, lettres après. */
export function documents(code: string): { cerfa: string[]; lettres: Lettre[]; contact: string | null; relance: Lettre; recours: Lettre | null } {
  const e = ENVOIS[code] ?? {};
  return { cerfa: (demarche(code)?.cerfa ?? []).filter((n) => CERFA[n]), lettres: (e.lettres ?? []).map(lettre), contact: e.contact ?? null, relance: lettre('relance'), recours: e.recours ? lettre(e.recours) : null };
}
const REF = /^Référence : (.+)$/m;
export const reference = (note: string) => REF.exec(note)?.[1].trim() ?? '';
export const noterEnvoi = (note: string, date: string, moyen: string, ref: string) => [ref ? note.replace(REF, '').replace(/\n{2,}/g, '\n').trim() : note, `Envoyée le ${date}, ${moyen}.`, ref && `Référence : ${ref}`].filter(Boolean).join('\n').slice(-2000);
export const adresse = (i: Infos) => [i.complement, `${i.numero} ${i.voie}`.trim(), `${i.codePostal} ${i.commune}`.trim()].filter(Boolean).join('\n');
/** Les mots à placer dans les lettres. L'adresse vient des informations saisies pour la visite, jamais de la base. */
export function mots(x: Demarche, d: Dossier, infos: Infos, base: Record<string, string>, dateDe: (j: string) => string): Record<string, string> {
  const e = ENVOIS[x.code] ?? {}, c = e.contact ? CONTACTS[e.contact] : null, m = demarche(x.code), recus = etatDemarche(x).papiers.filter((p) => p.fait).map((p) => p.texte), joints = [...(m?.cerfa ?? []).map((n) => `Formulaire « ${CERFA[n].titre} »`), ...recus], a = adresse(infos), ref = reference(x.note);
  return { ...base, prenom: majuscule(d.prenom), nom: majuscule(d.nom), demarche: x.titre, ...(x.deposee_le && { depot: dateDe(x.deposee_le) }), ...(ref && { reference: ref }), ...(joints.length && { pieces: joints.map((p) => `- ${p}`).join('\n') }),
    ...((c || e.service) && { destinataire: c ? `${c.nom.split(',')[0]}\n${c.adresse.replace(', ', '\n')}` : e.service! }), ...(a && { entete: [`${majuscule(d.prenom)} ${majuscule(d.nom)}`, a, afficherTelephone(d.telephone)].filter(Boolean).join('\n') + '\n\n' }) };
}
/** Message à la personne : seulement la liste des papiers, sans le nom de la démarche. */
export const messagePapiers = (d: Dossier, manque: string[], moi: string, tel: string) => `Bonjour ${majuscule(d.prenom)}, pour avancer sur votre dossier, il manque : ${manque.map((p) => p.charAt(0).toLowerCase() + p.slice(1)).join(', ')}. Pouvez-vous les apporter au prochain rendez-vous ?${tel ? ` Vous pouvez me joindre au ${tel}.` : ''} ${moi}, Emmaüs Connect`;

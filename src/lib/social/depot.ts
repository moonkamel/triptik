// Lien de dépôt : quels papiers demander, et comment préparer un fichier avant l'envoi.
import { majuscule } from '../messages';
import { vigilance } from './vigilance';
import { etatDemarche } from './parcours';
import { ouverte, type Demarche, type Document, type Dossier } from './types';

/** Sous la limite de l'hébergeur (4,5 Mo par envoi). */
export const TAILLE_MAX = 4e6, GARDE = 90;
export interface PieceDemandee { x: string | null; p: string; t: string }
/** Santé et numéro de sécurité sociale : jamais demandés. Timbres et codes : ce ne sont pas des papiers à photographier. */
const EXCLUS = /vitale|médical|timbre|code e-photo|^numéro/i;
export function piecesPossibles(demarches: Demarche[], docs: Document[] = []): PieceDemandee[] {
  return demarches.filter(ouverte).flatMap((x) => etatDemarche(x).papiers.filter((p) => !p.fait && !EXCLUS.test(p.texte) && !docs.some((k) => k.demarche_id === x.id && k.piece === p.cle)).map((p) => ({ x: x.id, p: p.cle, t: p.texte })));
}
/** Le même papier sert souvent à plusieurs démarches : on ne le demande qu'une fois. */
export const sansDouble = (l: PieceDemandee[]) => l.filter((k, i) => l.findIndex((y) => y.t.toLowerCase() === k.t.toLowerCase()) === i);
/** Au hasard, 256 bits. Fabriqué dans le navigateur : la base ne reçoit que l'empreinte. */
export function nouveauJeton(): string {
  for (;;) { const t = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''); if (!vigilance(t)) return t; }
}
export const empreinteDe = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** Ni le nom de la démarche, ni la liste des papiers : un SMS peut être lu par quelqu'un d'autre. */
export const messageDepot = (d: Dossier, url: string, fin: string, moi: string, tel: string) => `Bonjour ${majuscule(d.prenom)}, vous pouvez m'envoyer vos papiers avec ce lien, jusqu'au ${fin} : ${url}\nIl est personnel, ne le partagez pas.${tel ? ` Une question ? ${tel}.` : ''} ${moi}, Emmaüs Connect`;
export const aVerifier = (docs: Document[], dossier: string) => docs.filter((k) => k.dossier_id === dossier && !k.valide);

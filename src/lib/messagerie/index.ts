import 'server-only';
// Tout prestataire d'envoi respecte cette interface. Pour en changer :
// écrire un fichier voisin, puis l'ajouter à FOURNISSEURS.
import { simulateur } from './simulateur';

export interface Envoi { canal: 'sms' | 'mail'; destinataire: string; objet: string; texte: string; cle: string }
export type Evenement = { type: 'statut'; id: string; statut: 'envoye' | 'recu' | 'echec' } | { type: 'reponse'; id: string; texte: string };
export interface Fournisseur {
  nom: string;
  /** Vrai si rien ne part réellement. */
  factice: boolean;
  envoyer(e: Envoi): Promise<{ id: string; statut: 'envoye' | 'recu' | 'echec' }>;
  /** Vérifie la signature et traduit un retour du prestataire. null si non authentique. */
  lire(corps: string, entetes: Headers): Promise<Evenement | null>;
}
const FOURNISSEURS: Record<string, Fournisseur> = { simulateur };
export const fournisseur = (): Fournisseur => FOURNISSEURS[process.env.MESSAGERIE_FOURNISSEUR ?? 'simulateur'] ?? simulateur;

/** Comprend « OUI », « ok », « non merci »… Le reste est laissé à Justine. */
export function comprendre(texte: string): 'oui' | 'non' | 'autre' {
  const t = texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z ]/g, ' ').trim();
  if (/^(oui|ok|yes|d accord|c est ok|c est bon)( merci)?$/.test(t)) return 'oui';
  if (/^(non|no)( merci)?$/.test(t)) return 'non';
  return 'autre';
}

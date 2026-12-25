export interface Groupe { id: string; nom: string; ordre: number; session_id: string | null }
export interface Objectif { texte: string; fait: boolean }
export interface Dossier { id: string; groupe_id: string; candidat_id: string | null; prenom: string; nom: string; telephone: string; email: string; informe_le: string; statut: 'actif' | 'clos'; clos_le: string | null; objectifs: Objectif[]; mandat_fin: string | null; dernier_contact: string; version: number; cree_le: string }
export type EtatDemarche = 'a_preparer' | 'deposee' | 'bloquee' | 'finie' | 'abandonnee';
export interface Demarche { id: string; dossier_id: string; code: string; titre: string; etat: EtatDemarche; fait: string[]; echeance: string | null; deposee_le: string | null; finie_le: string | null; note: string; version: number; cree_le: string }
export type TypeEvenement = 'rdv' | 'appel' | 'message' | 'entretien' | 'note';
export interface Evenement { id: string; dossier_id: string; type: TypeEvenement; quand: string; texte: string; fait: boolean; version: number; cree_le: string }
/** Papier déposé avec le lien. Le contenu n'est jamais chargé avec la liste. */
export interface Document { id: string; dossier_id: string; demarche_id: string | null; piece: string; titre: string; type: 'image/jpeg' | 'application/pdf'; taille: number; recu_le: string; vu_le: string | null; valide: boolean; efface_le: string }
export interface Lien { id: string; dossier_id: string; pieces: { x: string | null; p: string; t: string }[]; expire_le: string; coupe_le: string | null; cree_le: string }
export const ETATS_DEMARCHE: Record<EtatDemarche, string> = { a_preparer: 'À préparer', deposee: 'Déposée', bloquee: 'Bloquée', finie: 'Terminée', abandonnee: 'Abandonnée' };
export const TYPES_EVENEMENT: Record<TypeEvenement, string> = { rdv: 'Rendez-vous', appel: 'Appel', message: 'Message', entretien: 'Entretien', note: 'Note' };
export const ouverte = (d: Demarche) => d.etat === 'a_preparer' || d.etat === 'deposee' || d.etat === 'bloquee';

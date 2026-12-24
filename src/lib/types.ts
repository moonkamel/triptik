export type Role = 'admin' | 'accompagnement' | 'formateur';
export type Etape = 'a_appeler' | 'a_rappeler' | 'attente_prescripteur' | 'convoque' | 'convocation_confirmee'
  | 'evalue' | 'integre' | 'liste_attente' | 'sorti';
export type Canal = 'appel' | 'sms' | 'mail' | 'whatsapp' | 'autre';

export interface Profil { id: string; prenom: string; role: Role; actif: boolean }
export interface Delais {
  premier_appel: number; sms_puis_appel: number; appel_puis_relance: number; relance_puis_prescripteur: number;
  prescripteur_relance: number; prescripteur_abandon: number; convocation_relance: number; rappel_evaluation: number;
  annonce_relance: number; purge_apres: number;
}
export interface Session {
  id: string; nom: string; active: boolean; date_debut: string; date_fin: string; date_rentree: string; heure_rentree: string;
  places_a11: number; places_a1: number; adresse: string; signataire: string; telephone_equipe: string;
  mode_envoi: 'manuel' | 'connecte'; whatsapp: boolean; sms_economique: boolean; delais: Delais;
  bilan: Bilan | null; purgee_le: string | null;
}
export interface Creneau { id: string; session_id: string; debut: string; places: number; a_verifier: boolean }
export interface Modele { cle: string; nom: string; ordre: number; objet: string; corps: string }
export interface Prescripteur { id: string; session_id: string; structure: string; nom: string; prenom: string; telephone: string; email: string }
export interface Reponses { cherche?: boolean; horaires?: boolean; session?: boolean; garde?: boolean }
export interface Candidat {
  id: string; session_id: string; inscrit_le: string | null; civilite: string; nom: string; prenom: string; telephone: string;
  email: string; ville: string; prescripteur_id: string | null; referent_id: string | null; dossier_a_verifier: boolean;
  verifie: boolean; etape: Etape; motif_sortie: string | null; rappel_le: string | null; ne_plus_contacter: boolean;
  creneau_id: string | null; creneau_choisi_le: string | null; responsable_id: string | null; reponses: Reponses; note: string;
  version: number; cree_le: string; maj_par: string | null; tally_id: string | null;
}
export interface Contact {
  id: string; candidat_id: string; prescripteur_id: string | null; journal_id: number | null; cible: 'candidat' | 'prescripteur';
  sens: 'sortant' | 'entrant'; canal: Canal; modele: string | null; resultat: string | null; texte: string; note: string;
  statut_envoi: 'en_cours' | 'envoye' | 'recu' | 'echec' | null; quand: string; par: string | null; annule_le: string | null;
}
export type NiveauFr = 'infra_a11' | 'a11' | 'a1' | 'a2';
export type NiveauNum = 'neant' | 'debutant' | 'intermediaire' | 'avance';
export type Decision = 'a11' | 'a1' | 'attente' | 'non_retenu';
export interface Evaluation {
  candidat_id: string; presence: 'present' | 'absent' | null; fr_po: NiveauFr | null; fr_co: NiveauFr | null;
  fr_pe: NiveauFr | null; fr_ce: NiveauFr | null; num_smartphone: NiveauNum | null; num_ordinateur: NiveauNum | null;
  commentaire: string; decision: Decision | null; motif_decision: string | null; decision_validee_le: string | null; version: number;
}
export interface LigneSalesforce {
  id: string; candidat_id: string; date_evaluation: string | null; statut_piste: string; reponse: string; cree_le: string; fait_le: string | null;
}
export interface LigneJournal {
  id: number; candidat_id: string | null; par: string | null; quand: string; action: string; detail: string; annulable: boolean; annule_le: string | null;
}
export interface Bilan {
  entonnoir: { nom: string; nombre: number }[]; delaiPremierContact: number | null;
  canaux: { canal: string; contactes: number; repondu: number; taux: number | null }[];
  motifs: { nom: string; nombre: number }[];
  structures: { structure: string; inscrits: number; presents: number; integres: number; sortis: number }[];
}

export const LIBELLE_ETAPE: Record<Etape, string> = {
  a_appeler: 'À appeler', a_rappeler: 'À rappeler', attente_prescripteur: 'Attente prescripteur', convoque: 'Convoqué',
  convocation_confirmee: 'Convocation confirmée', evalue: 'Évalué', integre: 'Intégré', liste_attente: "Liste d'attente", sorti: 'Sorti',
};
export const MOTIFS = ['Candidature refusée', 'Candidat plus intéressé', 'Inéligible', 'Pas de nouvelles',
  'Problème disponibilité y compris enfants', 'Réorientation', "Erreur d'orientation", 'Plus disponible', 'Niveau inadapté',
  'Indisponible', 'Report', 'Injoignable'];
export const NIVEAUX_FR: [NiveauFr, string][] = [['infra_a11', 'Infra A1.1'], ['a11', 'A1.1'], ['a1', 'A1'], ['a2', 'A2 et plus']];
export const NIVEAUX_NUM: [NiveauNum, string][] = [['neant', 'Néant'], ['debutant', 'Débutant'], ['intermediaire', 'Intermédiaire'], ['avance', 'Avancé']];
export const LIBELLE_DECISION: Record<Decision, string> = { a11: 'Groupe A1.1', a1: 'Groupe A1', attente: "Liste d'attente", non_retenu: 'Non retenu' };

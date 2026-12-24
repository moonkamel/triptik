// Règles de relance. Fonction pure : mêmes données, même date, même résultat.
// Elle propose une seule action ; rien n'est jamais envoyé automatiquement.
import { blocageSms, FERMETURE, jourParis, minutesParis, ouvresEntre, plusOuvres } from './dates';
import { estMobile } from './telephone';
import type { Candidat, Contact, Delais, Evaluation } from './types';

export type Compteur = 'a_contacter' | 'en_attente' | 'a_relancer' | 'prescripteur' | 'confirme';
export interface Action {
  type: 'appel' | 'message' | 'sortie' | 'presence';
  cible: 'candidat' | 'prescripteur';
  canal: 'appel' | 'sms' | 'mail';
  modele: string | null;
  libelle: string;
}
export interface Etat {
  compteur: Compteur | null;
  action: Action | null;
  raison: string;
  echeance: string | null;
  du: boolean;
  retard: number;
}
export interface Entree {
  candidat: Pick<Candidat, 'etape' | 'rappel_le' | 'creneau_choisi_le' | 'ne_plus_contacter' | 'telephone' | 'email' | 'cree_le'>;
  /** Début du rendez-vous d'évaluation, s'il est choisi. */
  creneau: string | null;
  prescripteur: { telephone: string; email: string } | null;
  contacts: Contact[];
  delais: Delais;
  maintenant: Date;
}

export const COMPTEURS: { cle: Compteur; nom: string }[] = [
  { cle: 'a_contacter', nom: 'À contacter' }, { cle: 'en_attente', nom: 'Contacté, en attente' },
  { cle: 'a_relancer', nom: 'À relancer' }, { cle: 'prescripteur', nom: 'Prescripteur à relancer' }, { cle: 'confirme', nom: 'Confirmé' },
];

const estMessage = (c: Contact) => c.sens === 'sortant' && (c.canal === 'sms' || c.canal === 'mail' || c.canal === 'whatsapp');
const valides = (cs: Contact[]) => cs.filter((c) => !c.annule_le).sort((a, b) => a.quand.localeCompare(b.quand));

export function calculerEtat(e: Entree): Etat {
  const { candidat: c, delais: d, maintenant } = e;
  const auj = jourParis(maintenant);
  const contacts = valides(e.contacts);

  const etat = (compteur: Compteur | 'selon', action: Action | null, raison: string, echeance: string | null, siDu: Compteur = 'a_relancer'): Etat => {
    // Trop tard pour un SMS aujourd'hui : il devient dû le prochain jour ouvré.
    if (echeance === auj && action?.canal === 'sms' && blocageSms(maintenant) && minutesParis(maintenant) >= FERMETURE) echeance = plusOuvres(auj, 1);
    const du = echeance !== null && echeance <= auj;
    return { compteur: compteur === 'selon' ? (du ? siDu : 'en_attente') : compteur, action, raison, echeance, du, retard: du ? ouvresEntre(echeance!, auj) : 0 };
  };
  const appel = (libelle = 'Appeler'): Action => ({ type: 'appel', cible: 'candidat', canal: 'appel', modele: null, libelle });
  // SMS si le numéro est un portable, sinon mail, sinon appel.
  const message = (modele: string, nom: string): Action =>
    estMobile(c.telephone) ? { type: 'message', cible: 'candidat', canal: 'sms', modele, libelle: `${nom} par SMS` }
      : c.email ? { type: 'message', cible: 'candidat', canal: 'mail', modele, libelle: `${nom} par mail` } : appel();
  const sortie = (libelle: string): Action => ({ type: 'sortie', cible: 'candidat', canal: 'appel', modele: null, libelle });

  if (!['a_appeler', 'a_rappeler', 'attente_prescripteur', 'convoque', 'convocation_confirmee'].includes(c.etape))
    return { compteur: null, action: null, raison: '', echeance: null, du: false, retard: 0 };

  const joignable = c.telephone !== '' || c.email !== '';
  const dernier = contacts.at(-1);
  // Une réponse, ou un appel décroché, arrête les relances en cours.
  const estReponse = (k: Contact) => k.sens === 'entrant' || (k.canal === 'appel' && k.resultat !== 'ne_repond_pas');
  const iRep = contacts.findLastIndex(estReponse);
  const reponse = iRep >= 0 ? contacts[iRep] : null;
  const cycle = contacts.slice(iRep + 1).filter((k) => k.sens === 'sortant' && k.statut_envoi !== 'echec');
  const versPresc = cycle.filter((k) => k.cible === 'prescripteur');
  const versCandidat = cycle.filter((k) => k.cible === 'candidat');

  // 1. Une date choisie par Justine passe avant toutes les règles.
  if (c.rappel_le) {
    const ech = jourParis(c.rappel_le);
    const compteur = c.etape === 'convocation_confirmee' ? 'confirme' : contacts.length === 0 ? 'a_contacter' : 'selon';
    return etat(compteur, appel('Rappeler'), 'Rappel prévu', ech);
  }

  // 2. Aucun contact : premier appel.
  if (contacts.length === 0 && c.etape === 'a_appeler') {
    const ech = plusOuvres(jourParis(c.cree_le), d.premier_appel);
    const x = joignable
      ? etat('a_contacter', c.telephone ? appel() : message('relance', 'Écrire'), 'Nouveau candidat', ech)
      : etat('a_contacter', prescripteur(e, versPresc), 'Aucun téléphone ni mail : demander au prescripteur', ech);
    // Un nouveau est toujours à traiter, sans attendre l'échéance.
    return { ...x, du: true };
  }

  // 3. Un message qui n'est pas arrivé.
  if (dernier?.statut_envoi === 'echec' && dernier.cible === 'candidat')
    return etat(c.etape === 'convocation_confirmee' ? 'confirme' : 'selon', c.telephone ? appel() : prescripteur(e, versPresc), "Le message n'est pas arrivé", jourParis(dernier.quand));

  // 4. Rendez-vous d'évaluation.
  if ((c.etape === 'convoque' || c.etape === 'convocation_confirmee') && e.creneau) return rendezVous();

  // 5. Prescripteur sollicité, ou question à lui poser.
  if (c.etape === 'attente_prescripteur' || versPresc.length > 0) return suitePrescripteur();

  // 6. Le candidat ou le prescripteur vient de répondre.
  if (reponse && versCandidat.length === 0) {
    const j = jourParis(reponse.quand);
    if (reponse.cible === 'prescripteur') return etat('selon', joignable ? appel() : sortie('Choisir la suite'), 'Le prescripteur a répondu', j);
    if (reponse.resultat === 'absent') return etat('selon', appel(), "Absent(e) à l'évaluation", j);
    if (reponse.resultat === 'non') return etat('selon', sortie('Choisir la suite'), 'A répondu NON', j);
    if (reponse.resultat === 'oui') return etat('selon', appel(), 'A répondu OUI : choisir une date', j);
    return etat('selon', appel(), reponse.sens === 'entrant' ? 'A répondu : à rappeler' : 'Suite à donner après le dernier appel', j);
  }
  if (c.etape === 'convoque' || c.etape === 'convocation_confirmee') return etat('selon', appel('Choisir une date'), "Pas de date d'évaluation", auj);

  // 7. Suite normale : appel, SMS, appel, relance, prescripteur.
  const appels = versCandidat.filter((k) => k.canal === 'appel'), messages = versCandidat.filter(estMessage);
  const dc = versCandidat.at(-1);
  if (!dc) return etat('selon', joignable ? appel() : prescripteur(e, versPresc), 'À appeler', auj);
  const jDernier = jourParis(dc.quand);
  const peutEcrire = estMobile(c.telephone) || c.email !== '';
  if (!peutEcrire) {
    return appels.length < 2 ? etat('selon', appel(), 'Appel sans réponse, pas de portable', plusOuvres(jDernier, d.sms_puis_appel))
      : etat('selon', prescripteur(e, versPresc), `${appels.length} appels sans réponse`, plusOuvres(jDernier, d.relance_puis_prescripteur), 'prescripteur');
  }
  if (messages.length === 0) return etat('selon', message('sms_apres_appel', 'Écrire'), 'Appel sans réponse', plusOuvres(jDernier, 0));
  if (messages.length === 1) {
    return dc.canal !== 'appel' && c.telephone
      ? etat('selon', appel(), 'Message sans réponse', plusOuvres(jDernier, d.sms_puis_appel))
      : etat('selon', message('relance', 'Relancer'), 'Toujours pas de réponse', plusOuvres(jDernier, d.appel_puis_relance));
  }
  return etat('selon', prescripteur(e, versPresc), 'Injoignable malgré les relances', plusOuvres(jDernier, d.relance_puis_prescripteur), 'prescripteur');

  function suitePrescripteur(): Etat {
    if (versPresc.length === 0) return etat('selon', prescripteur(e, []), 'Un point à préciser', plusOuvres(jourParis(dernier?.quand ?? maintenant), 0), 'prescripteur');
    const jd = jourParis(versPresc.at(-1)!.quand);
    if (versPresc.length === 1) return etat('selon', prescripteur(e, versPresc), 'Le prescripteur ne répond pas', plusOuvres(jd, d.prescripteur_relance), 'prescripteur');
    return etat('selon', sortie('Proposer « Injoignable »'), 'Ni le candidat ni le prescripteur ne répondent', plusOuvres(jd, d.prescripteur_abandon), 'prescripteur');
  }

  function rendezVous(): Etat {
    const jEval = jourParis(e.creneau!);
    const confirme = c.etape === 'convocation_confirmee';
    const base = confirme ? 'confirme' : 'selon';
    if (auj > jEval || (auj === jEval && maintenant >= new Date(e.creneau!)))
      return etat(base, { type: 'presence', cible: 'candidat', canal: 'appel', modele: null, libelle: 'Noter la présence' }, "L'évaluation a eu lieu", jEval);
    const depuis = contacts.filter((k) => k.sens === 'sortant' && k.cible === 'candidat' && k.statut_envoi !== 'echec' && (!c.creneau_choisi_le || k.quand >= c.creneau_choisi_le));
    const msgs = depuis.filter(estMessage);
    const conv = msgs.find((k) => k.modele === 'convocation');
    if (!conv && !confirme) return etat('selon', message('convocation', 'Envoyer la convocation'), 'Date choisie, convocation à envoyer', jourParis(c.creneau_choisi_le ?? maintenant));
    const jRappel = plusOuvres(jEval, -d.rappel_evaluation), veille = plusOuvres(jEval, -1);
    const dernierMsg = msgs.at(-1);
    const rappelFait = dernierMsg !== undefined && jourParis(dernierMsg.quand) >= jRappel;
    if (confirme) {
      return rappelFait || auj >= jEval ? etat('confirme', null, 'Rendez-vous confirmé', null)
        : etat('confirme', message('rappel_evaluation', 'Rappeler'), "Rappel avant l'évaluation", jRappel);
    }
    if (reponse?.resultat === 'non' && reponse.sens === 'entrant' && reponse.quand >= (conv?.quand ?? ''))
      return etat('selon', appel(), 'Ne peut pas venir : choisir une autre date', jourParis(reponse.quand));
    if (reponse?.resultat === 'autre' && reponse.sens === 'entrant' && !depuis.some((k) => k.quand > reponse.quand))
      return etat('selon', appel(), 'A répondu : à rappeler', jourParis(reponse.quand));
    const appelVeille = depuis.some((k) => k.canal === 'appel' && jourParis(k.quand) >= veille);
    if (auj >= veille) {
      return appelVeille ? etat('en_attente', null, "Attendre l'évaluation", null) : etat('selon', appel(), 'Évaluation demain, pas de confirmation', rappelFait || auj > veille ? veille : auj);
    }
    if (auj >= jRappel) return rappelFait ? etat('selon', appel(), 'Pas de confirmation', veille) : etat('selon', message('rappel_evaluation', 'Rappeler'), "Rappel avant l'évaluation", jRappel);
    const dernierSortant = depuis.at(-1)!;
    const relanceFaite = msgs.length > 1;
    const suite = plusOuvres(jourParis(dernierSortant.quand), d.convocation_relance);
    if (!relanceFaite && suite < jRappel) return etat('selon', message('rappel_evaluation', 'Relancer'), 'Convocation sans réponse', suite);
    return etat('selon', message('rappel_evaluation', 'Rappeler'), 'En attente de confirmation', jRappel);
  }
}

/** Premier message au prescripteur : mail, sinon SMS. Relance : l'autre canal si possible. */
function prescripteur(e: Entree, deja: Contact[]): Action {
  const p = e.prescripteur, question = e.candidat.etape === 'attente_prescripteur';
  if (!p || (!p.email && !p.telephone)) return { type: 'sortie', cible: 'candidat', canal: 'appel', modele: null, libelle: 'Choisir la suite' };
  const mobile = estMobile(p.telephone), relance = deja.length > 0, dernier = deja.at(-1)?.canal;
  const canal = !relance ? (p.email ? 'mail' : mobile ? 'sms' : 'appel')
    : dernier === 'mail' ? (mobile ? 'sms' : p.telephone ? 'appel' : 'mail') : p.email ? 'mail' : dernier === 'sms' ? 'appel' : mobile ? 'sms' : 'appel';
  const nom = { mail: 'par mail', sms: 'par SMS', appel: 'par téléphone' }[canal];
  return {
    type: canal === 'appel' ? 'appel' : 'message', cible: 'prescripteur', canal,
    modele: canal === 'appel' ? null : question && !relance ? 'prescripteur_question' : !relance ? 'prescripteur_injoignable' : canal === 'sms' ? 'prescripteur_relance_sms' : 'prescripteur_relance_mail',
    libelle: `${relance ? 'Relancer' : 'Contacter'} le prescripteur ${nom}`,
  };
}

/** Après le comité : résultat au candidat, au prescripteur, relance, puis rentrée. */
export interface Annonce { candidat: 'a_envoyer' | 'attente' | 'a_relancer' | 'repondu' | 'fait'; prescripteur: 'a_envoyer' | 'fait'; rentree: 'a_envoyer' | 'fait' | null; modele: string; reponse: string | null }
export function calculerAnnonce(c: Candidat, ev: Evaluation | undefined, tous: Contact[], delais: Delais, maintenant: Date): Annonce | null {
  if (!ev?.decision || !ev.decision_validee_le) return null;
  const cs = valides(tous).filter((k) => k.quand >= ev.decision_validee_le!);
  const modele = ev.decision === 'attente' ? 'liste_attente' : ev.decision === 'non_retenu' ? 'refus' : 'integration';
  const sortants = cs.filter((k) => k.sens === 'sortant' && k.cible === 'candidat' && k.statut_envoi !== 'echec');
  const annonce = sortants.find((k) => k.modele === modele || k.canal === 'appel' && k.resultat !== 'ne_repond_pas');
  const rep = cs.findLast((k) => k.sens === 'entrant' && k.cible === 'candidat');
  const der = sortants.at(-1);
  const etat = !annonce ? 'a_envoyer' : modele !== 'integration' ? 'fait' : rep ? 'repondu'
    : jourParis(maintenant) >= plusOuvres(jourParis(der!.quand), delais.annonce_relance) ? 'a_relancer' : 'attente';
  return {
    candidat: etat, modele, reponse: rep?.resultat ?? null,
    prescripteur: cs.some((k) => k.cible === 'prescripteur' && k.modele === 'prescripteur_resultat' && k.statut_envoi !== 'echec') ? 'fait' : 'a_envoyer',
    rentree: modele === 'integration' && rep?.resultat === 'oui' ? (sortants.some((k) => k.modele === 'rentree') ? 'fait' : 'a_envoyer') : null,
  };
}

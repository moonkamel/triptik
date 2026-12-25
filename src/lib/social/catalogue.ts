import empreintes from './empreintes.json' with { type: 'json' };
// Démarches, formulaires, portails et contacts. Les délais et recours viennent de la fiche officielle citée ; les pièces sont indicatives.
// « npm run verifier-officiel » compare ce fichier aux sites officiels. Ne rien ajouter ici sans fiche.
export const VERIFIE_LE = '2026-12-24';
const SP = 'https://www.service-public.gouv.fr/particuliers/vosdroits/';
export const lienFiche = (id: string) => SP + id;
export const lienCerfa = (n: string) => `https://www.formulaires.service-public.gouv.fr/gf/cerfa_${n}.do`;

export const THEMES = { droits: 'Droits et aides', logement: 'Logement', sejour: 'Séjour et famille', emploi: 'Emploi et mobilité', argent: 'Banque et impôts' } as const;
export type Theme = keyof typeof THEMES;

/** « source » : page de service-public qui donne ce lien. */
export interface Portail { nom: string; url: string; source: string; aide?: string }
export const PORTAILS = {
  droits: { nom: 'Mes droits sociaux', url: 'https://www.mesdroitssociaux.gouv.fr', source: 'R54933', aide: 'Estimer toutes les aides en une fois' },
  caf: { nom: 'Mon compte Caf', url: 'https://www.caf.fr', source: 'annuaire', aide: 'Demandes, ressources, courriers' },
  rsa: { nom: 'Demande de RSA (Caf)', url: 'https://wwwd.caf.fr/wps/portal/caffr/aidesetservices/lesservicesenligne/faireunedemandedeprestation#/solidariteetactivite', source: 'R50282' },
  prime: { nom: "Simuler et demander la prime d'activité", url: 'https://wwwd.caf.fr/wps/portal/caffr/simulateurpa/', source: 'R42724' },
  apl: { nom: "Simuler l'aide au logement", url: 'https://wwwd.caf.fr/wps/portal/caffr/aidesetdemarches/mesdemarches/faireunesimulation/lelogement#/preparation', source: 'R2972' },
  ameli: { nom: 'Compte ameli', url: 'https://www.ameli.fr', source: 'annuaire', aide: 'Assurance maladie, attestations' },
  logement: { nom: 'Demande de logement social', url: 'https://www.demande-logement-social.gouv.fr/compte/connexion', source: 'R34754', aide: 'Créer, renouveler, suivre' },
  visale: { nom: 'Visale', url: 'https://site.actionlogement.fr/eligibilite-visale/', source: 'R57639', aide: 'Caution gratuite pour louer' },
  anef: { nom: 'Étrangers en France (ANEF)', url: 'https://administration-etrangers-en-france.interieur.gouv.fr/particuliers/#/', source: 'R59398', aide: 'Titres de séjour, voyage, naturalisation' },
  ofpra: { nom: "Actes d'état civil Ofpra", url: 'https://www.ofpra.gouv.fr/demarches-en-ligne-bpi', source: 'R63676', aide: 'Actes de naissance et de mariage' },
  visas: { nom: 'France-Visas', url: 'https://france-visas.gouv.fr/web/france-visas/assistant-visa#/', source: 'R56971' },
  ft: { nom: 'France Travail', url: 'https://candidat.francetravail.fr/inscription-en-ligne/', source: 'R49998', aide: "S'inscrire, s'actualiser" },
  diplome: { nom: 'Enic-Naric', url: 'https://phoenix.france-education-international.fr/inscriptions/', source: 'R38515', aide: 'Diplômes étrangers' },
  permis: { nom: 'France Titres (permis)', url: 'https://permisdeconduire.ants.gouv.fr/demarches-en-ligne/echanger-un-permis-etranger', source: 'R55669', aide: "Échange d'un permis étranger" },
  impots: { nom: 'Impôts', url: 'https://cfspart.impots.gouv.fr/LoginMDP', source: 'R3120', aide: "Déclarer, avis d'impôt" },
  bdf: { nom: 'Banque de France', url: 'https://accueil.banque-france.fr/index.html#/accueil', source: 'R52881', aide: 'Droit au compte, surendettement' },
  energie: { nom: 'Chèque énergie', url: 'https://guichet.chequeenergie.gouv.fr/guichetchq/verifier-mon-eligibilite', source: 'R59559' },
} satisfies Record<string, Portail>;
export type CodePortail = keyof typeof PORTAILS;
/** Connexion au nom de la personne, avec son mandat. Réservé aux structures habilitées. */
export const AIDANTS_CONNECT = 'https://aidantsconnect.beta.gouv.fr/';

export interface Cerfa { titre: string; remplissable?: boolean }
export const CERFA: Record<string, Cerfa> = {
  '12504': { titre: 'Complémentaire santé solidaire', remplissable: true },
  '15763': { titre: "Ouverture des droits à l'assurance maladie", remplissable: true },
  '14069': { titre: 'Demande de logement social', remplissable: true },
  '15036': { titre: 'Recours Dalo (logement)', remplissable: true },
  '15037': { titre: 'Recours Daho (hébergement)', remplissable: true },
  '16029': { titre: 'Demande de domiciliation', remplissable: true },
  '16146': { titre: 'Aide juridictionnelle', remplissable: true },
  '11423': { titre: 'Déclaration de situation (Caf)', remplissable: true },
  '12485': { titre: 'Choix du médecin traitant', remplissable: true },
  '11436': { titre: 'Regroupement familial', remplissable: true },
  '12753': { titre: 'Naturalisation (dossier papier)', remplissable: true },
  '15692': { titre: 'Demande à la MDPH' },
  '17620': { titre: "Aide médicale de l'État" },
};
/** Début du SHA-256 du PDF relu le jour de VERIFIE_LE. Rempli par « verifier-officiel --noter ». */
export const empreinteConnue = (n: string) => (empreintes as Record<string, string>)[n];

export interface Contact { nom: string; adresse: string; telephone: string; site?: string; themes: Theme[]; annuaire: string }
const AN = 'https://lannuaire.service-public.gouv.fr/hauts-de-france/nord/';
export const CONTACTS: Record<string, Contact> = {
  ccas: { nom: 'CCAS de Roubaix', adresse: '9 rue Pellart, 59100 Roubaix', telephone: '03 20 81 57 57', site: 'https://www.ville-roubaix.fr/', themes: ['droits', 'logement', 'argent'], annuaire: AN + '7b21fb07-ec25-4647-97b3-240075a2f059' },
  caf: { nom: 'Caf du Nord, accueil de Roubaix', adresse: '124 boulevard Gambetta, 59100 Roubaix', telephone: '32 30', site: 'https://www.caf.fr', themes: ['droits', 'logement'], annuaire: AN + '03b786a7-1d8f-4072-8423-0bec0cccc115' },
  cpam: { nom: 'Assurance maladie (CPAM), accueil de Roubaix', adresse: '6 rue Rémy-Cogghe, 59100 Roubaix', telephone: '36 46', site: 'https://www.ameli.fr', themes: ['droits'], annuaire: AN + '52da9534-97c3-47e9-b9af-4cb9edc16ec0' },
  fs1: { nom: 'France services, avenue de Verdun', adresse: '71 avenue de Verdun, 59100 Roubaix', telephone: '03 20 99 10 28', site: 'https://www.france-services.gouv.fr', themes: ['droits', 'argent', 'emploi'], annuaire: AN + '1146c415-481e-4abd-bf26-a7e0c888ffd7' },
  fs2: { nom: "France services, rue de l'Épeule", adresse: "173 rue de l'Épeule, 59100 Roubaix", telephone: '03 20 01 08 45', site: 'https://www.france-services.gouv.fr', themes: ['droits', 'argent', 'emploi'], annuaire: AN + 'c278daef-fb2f-48fe-8a44-fde2242778b9' },
  mjd: { nom: 'Maison de justice et du droit de Roubaix', adresse: '', telephone: '03 20 99 10 05', site: 'https://www.cdad-nord.justice.fr', themes: ['droits', 'sejour'], annuaire: AN + 'b4797d45-bf89-49bd-b9fa-2d7ff29c243c' },
  mdph: { nom: 'MDPH du Nord, siège de Lille', adresse: '51 rue Gustave-Delory, 59040 Lille', telephone: '03 59 73 73 73', site: 'https://mdph.lenord.fr/', themes: ['droits'], annuaire: AN + '36e29ccf-ba6b-4f7f-a123-bbe3a6e6a813' },
  mairie: { nom: 'Mairie de Roubaix', adresse: "17 Grand'place, 59100 Roubaix", telephone: '03 20 66 46 00', site: 'https://www.ville-roubaix.fr/', themes: ['logement', 'sejour'], annuaire: AN + '54ea713c-a332-4ad0-8329-4d23dbb132e4' },
  adil: { nom: 'ADIL du Nord, Tourcoing (conseil logement)', adresse: '10 place Victor-Hassebroucq, 59200 Tourcoing', telephone: '03 59 61 62 59', site: 'https://www.adilnord.fr', themes: ['logement'], annuaire: AN + '57e41d53-d22c-46ab-926b-f08bb1a9f376' },
  pref: { nom: 'Préfecture du Nord', adresse: '12 rue Jean-sans-Peur, 59000 Lille', telephone: '03 20 30 59 59', site: 'https://www.nord.gouv.fr/', themes: ['sejour', 'logement'], annuaire: AN + '88df876f-8048-41cd-b985-d796bd21580e' },
  ofii: { nom: 'OFII, direction de Lille', adresse: '107 boulevard de la Liberté, 59000 Lille', telephone: '03 20 99 98 60', site: 'https://www.ofii.fr', themes: ['sejour'], annuaire: AN + '93aa3f00-9a64-4504-ad5e-74d72419b65b' },
  ft1: { nom: 'France Travail Roubaix Centre', adresse: '74 Grande Rue, 59100 Roubaix', telephone: '39 49', site: 'https://www.francetravail.fr/accueil/', themes: ['emploi'], annuaire: AN + '3df33146-2f1d-4704-8583-0afa534174a4' },
  ft2: { nom: 'France Travail Roubaix Les Prés', adresse: '30 boulevard de Mulhouse, 59100 Roubaix', telephone: '39 49', site: 'https://www.francetravail.fr/accueil/', themes: ['emploi'], annuaire: AN + '554a131f-69a5-4616-bcf6-cc23a01f9493' },
  ml: { nom: 'Mission locale de Roubaix (16-25 ans)', adresse: '92 avenue Jean-Baptiste-Lebas, 59100 Roubaix', telephone: '03 62 26 04 00', site: 'https://www.mlroubaix.com/', themes: ['emploi'], annuaire: AN + '9962d11a-9523-4d41-a142-56d67ba0f661' },
  bdf: { nom: 'Banque de France, Lille', adresse: '75 rue Royale, 59023 Lille', telephone: '34 14', site: 'https://www.banque-france.fr', themes: ['argent'], annuaire: AN + '020e67fa-92a4-4693-8105-26d3aacae77e' },
};

export interface Modele {
  code: string; theme: Theme; titre: string; pour: string; fiche: string; fiches?: { id: string; nom: string }[];
  etapes: string[]; pieces: string[]; portails?: CodePortail[]; cerfa?: string[]; contacts?: string[];
  /** Délai de réponse après le dépôt : l'outil propose la date de relance. */
  reponse?: { jours: number; texte: string }; refus?: string; attention?: string;
  /** Révèle la santé ou la situation administrative : guide à lire, jamais rattaché à une personne. */
  guideSeul?: true;
}
const ID = "Pièce d'identité ou titre de séjour", RIB = 'RIB', DOM = 'Justificatif de domicile';
export const DEMARCHES: Modele[] = [
  { code: 'rsa', theme: 'droits', titre: 'RSA', pour: '25 ans ou plus, avec peu ou pas de ressources. Autres règles avant 25 ans.', fiche: 'F19778', fiches: [{ id: 'F286', nom: 'RSA du jeune actif' }],
    etapes: ['Faire la simulation', 'Déposer la demande en ligne à la Caf', "Signer le contrat d'engagement", 'Prévoir la déclaration de ressources tous les 3 mois'], pieces: [ID, RIB, 'Ressources des 3 derniers mois'], portails: ['rsa', 'droits'], contacts: ['caf', 'ccas'],
    refus: "Recours préalable devant le président du Département, puis tribunal administratif.", attention: 'Le RSA est dû à partir du premier jour du mois de la demande : déposer sans attendre la fin du mois.' },
  { code: 'prime-activite', theme: 'droits', titre: "Prime d'activité", pour: 'Personne qui travaille avec des revenus modestes.', fiche: 'F2882',
    etapes: ['Faire la simulation', 'Déposer la demande en ligne', 'Prévoir la déclaration de ressources tous les 3 mois'], pieces: [ID, RIB, 'Bulletins de salaire'], portails: ['prime'], contacts: ['caf'],
    refus: 'Recours à la commission de recours amiable de la Caf dans les 2 mois.', attention: 'Hors Union européenne : 5 ans de titre de séjour autorisant à travailler, sauf notamment réfugiés et titulaires d’une carte de résident.' },
  { code: 'allocations-familiales', theme: 'droits', titre: 'Allocations familiales', pour: 'Famille avec au moins 2 enfants à charge.', fiche: 'F13213',
    etapes: ['Déclarer la situation de la famille à la Caf', 'Transmettre les pièces demandées', 'Vérifier le premier versement'], pieces: ['Titres de séjour des parents', "Actes de naissance des enfants", RIB], portails: ['caf'], cerfa: ['11423'], contacts: ['caf'] },
  { code: 'assurance-maladie', theme: 'droits', titre: "Ouverture des droits à l'assurance maladie", pour: 'Personne qui travaille, ou qui réside en France de façon stable et régulière.', fiche: 'F34308',
    etapes: ['Remplir le formulaire', "L'envoyer à la CPAM avec les pièces", "Recevoir l'attestation de droits", 'Créer le compte ameli', 'Déclarer un médecin traitant'], pieces: [ID, "Acte de naissance", RIB, 'Justificatif de résidence en France'], portails: ['ameli'], cerfa: ['15763', '12485'], contacts: ['cpam'],
    attention: 'Sans activité professionnelle, il faut en principe 3 mois de résidence. Certaines personnes en sont dispensées : voir la fiche.' },
  { code: 'c2s', theme: 'droits', titre: 'Complémentaire santé solidaire', pour: 'Ressources modestes. Gratuite ou avec une petite participation.', fiche: 'F10027',
    etapes: ['Estimer le droit', 'Déposer la demande (ameli ou formulaire)', 'Recevoir la décision', "Noter la date de fin de l'attestation"], pieces: ["Avis d'impôt ou de situation déclarative", 'Ressources des 12 derniers mois', 'Demande de RSA en cours : attestation de ressources de la Caf'], portails: ['ameli', 'droits'], cerfa: ['12504'], contacts: ['cpam'],
    reponse: { jours: 60, texte: 'Réponse sous 2 mois. Sans réponse après 2 mois, la demande est acceptée.' }, refus: 'Commission de recours amiable dans les 2 mois.', attention: 'Valable 1 an. À renouveler entre 4 et 2 mois avant la date de fin.' },
  { code: 'aide-juridictionnelle', theme: 'droits', titre: 'Aide juridictionnelle', pour: "Personne qui a besoin d'un avocat et dont les ressources sont sous le plafond.", fiche: 'F18074',
    etapes: ['Vérifier les plafonds sur la fiche', 'Remplir le formulaire', "Le déposer au bureau d'aide juridictionnelle du tribunal", "Transmettre la décision à l'avocat"], pieces: [ID, "Dernier avis d'impôt", 'Justificatif de ressources', "Papiers de l'affaire"], cerfa: ['16146'], contacts: ['mjd'],
    attention: "Les frais payés avant la décision ne sont pas remboursés : demander l'aide avant d'engager des frais." },
  { code: 'ame', theme: 'droits', titre: "Aide médicale de l'État", pour: "Personne sans titre de séjour, en France depuis plus de 3 mois, avec peu de ressources.", fiche: 'F3079', guideSeul: true,
    etapes: ['Remplir le formulaire', 'Le déposer à la CPAM'], pieces: ["Justificatif d'identité", 'Preuves de présence en France depuis plus de 3 mois', 'Justificatif de ressources'], cerfa: ['17620'], contacts: ['cpam', 'ccas'], attention: "Un demandeur d'asile n'y a pas droit : il relève de l'assurance maladie." },
  { code: 'mdph', theme: 'droits', titre: 'Demande à la MDPH', pour: 'Personne en situation de handicap.', fiche: 'R19993', guideSeul: true,
    etapes: ['Remplir le formulaire', 'Joindre le certificat médical', 'Déposer le dossier à la MDPH'], pieces: ["Pièce d'identité", DOM, 'Certificat médical, sous pli fermé'], cerfa: ['15692'], contacts: ['mdph'] },

  { code: 'logement-social', theme: 'logement', titre: 'Demande de logement social', pour: 'Personne en séjour régulier, sous les plafonds de ressources.', fiche: 'F10007', fiches: [{ id: 'F869', nom: "Conditions pour l'obtenir" }],
    etapes: ['Créer la demande en ligne ou au guichet', "Garder l'attestation avec le numéro unique", 'Compléter le dossier', 'Noter la date limite de renouvellement'], pieces: ["Titre de séjour ou pièce d'identité", "Avis d'imposition", 'Justificatifs de ressources', 'Quittance de loyer ou attestation d’hébergement'], portails: ['logement'], cerfa: ['14069'], contacts: ['mairie', 'adil'],
    attention: "À renouveler chaque année, à partir de la date d'enregistrement. Sinon, la demande est radiée et perd son ancienneté." },
  { code: 'aide-logement', theme: 'logement', titre: 'Aide au logement (APL, ALS, ALF)', pour: 'Locataire ou résident, selon les ressources et le logement.', fiche: 'F12006', fiches: [{ id: 'F31864', nom: "Quelle aide selon le logement" }],
    etapes: ['Faire la simulation', 'Déposer la demande à la Caf', "Demander l'attestation de loyer au propriétaire"], pieces: ['Bail ou contrat de résidence', 'Attestation de loyer', RIB, 'Titre de séjour'], portails: ['apl', 'caf'], contacts: ['caf', 'adil'] },
  { code: 'dalo', theme: 'logement', titre: 'Recours Dalo (logement)', pour: 'Personne mal logée ou sans réponse à sa demande de logement social.', fiche: 'F18005',
    etapes: ['Vérifier que la demande de logement social est à jour', 'Remplir le recours', "L'envoyer à la commission de médiation", "Garder l'accusé de réception", 'Lire la décision'], pieces: ['Attestation de demande de logement social', 'Titre de séjour', 'Justificatifs de la situation de logement', 'Justificatifs de ressources'], cerfa: ['15036'], contacts: ['pref', 'adil'],
    reponse: { jours: 91, texte: "Décision sous 3 mois à partir de l'accusé de réception. Si la personne est prioritaire, proposition sous 6 mois." }, attention: 'La demande de logement social doit rester active pendant le recours.' },
  { code: 'daho', theme: 'logement', titre: 'Recours Daho (hébergement)', pour: "Personne qui a demandé un hébergement sans obtenir de solution adaptée.", fiche: 'F20343',
    etapes: ["Rassembler les preuves des demandes d'hébergement", 'Remplir le recours', "L'envoyer à la commission", "Garder l'accusé de réception"], pieces: ["Preuves des demandes d'hébergement", ID], cerfa: ['15037'], contacts: ['pref', 'ccas'],
    reponse: { jours: 42, texte: "Décision sous 6 semaines à partir de l'accusé de réception." }, refus: 'Recours gracieux dans les 2 mois, puis tribunal administratif.', attention: "L'absence de démarches déjà faites peut conduire à un rejet." },
  { code: 'domiciliation', theme: 'logement', titre: 'Domiciliation', pour: 'Personne sans adresse stable, pour recevoir son courrier et ouvrir ses droits.', fiche: 'F17317',
    etapes: ['Remplir le formulaire', 'Le déposer au CCAS ou dans un organisme agréé', "Passer l'entretien", "Recevoir l'attestation"], pieces: ["Pièce d'identité si possible", 'Preuve du lien avec la commune'], cerfa: ['16029'], contacts: ['ccas'],
    reponse: { jours: 60, texte: 'Décision écrite sous 2 mois.' }, attention: 'Valable 1 an. À renouveler au moins 2 mois avant la fin. La personne doit se manifester au moins une fois tous les 3 mois.' },
  { code: 'visale', theme: 'logement', titre: 'Garantie Visale', pour: "Locataire sans garant. Les conditions dépendent de l'âge et de la situation.", fiche: 'F33453',
    etapes: ["Tester l'éligibilité", 'Demander le visa avant de signer le bail', 'Donner le visa au propriétaire'], pieces: [ID, 'Justificatifs de situation et de ressources'], portails: ['visale'], contacts: ['adil'], attention: "La garantie est gratuite. Les loyers avancés par Action Logement sont à rembourser." },
  { code: 'fsl', theme: 'logement', titre: 'Fonds de solidarité logement (FSL)', pour: "Dépôt de garantie, premier loyer, déménagement ou factures difficiles à payer.", fiche: 'F1334',
    etapes: ['Demander au CCAS quel service reçoit les demandes', 'Constituer le dossier', 'Suivre la décision'], pieces: ['Justificatifs de ressources et de charges', 'Bail, devis ou facture', RIB], contacts: ['ccas', 'adil'], attention: "L'aide est un prêt ou une subvention, selon des règles locales. Elle n'est jamais automatique." },
  { code: 'impayes', theme: 'logement', titre: 'Loyers impayés', pour: 'Locataire en retard de loyer ou menacé d’expulsion.', fiche: 'F31272',
    etapes: ['Reprendre le paiement, même en partie', "Proposer un plan d'apurement au propriétaire", 'Demander le FSL', "Contacter l'ADIL"], pieces: ['Bail', 'Décompte de la dette', 'Commandement de payer reçu', 'Justificatifs de ressources'], contacts: ['adil', 'ccas', 'caf'],
    reponse: { jours: 42, texte: '6 semaines pour payer après un commandement de payer.' }, attention: 'Un commandement de payer est urgent. Aller à l’audience, même en cas de dette partiellement réglée.' },

  { code: 'titre-sejour', theme: 'sejour', titre: 'Titre de séjour : demande ou renouvellement', pour: 'Réfugié, protection subsidiaire ou autre titre.', fiche: 'F15401', fiches: [{ id: 'F2689', nom: 'Protection subsidiaire' }, { id: 'F15763', nom: 'Le récépissé' }, { id: 'F31969', nom: 'En cas de difficulté' }, { id: 'F39530', nom: "L'examen civique" }],
    etapes: ['Noter la date de fin du titre dans « échéance »', 'Préparer les pièces sur le site ANEF', 'Déposer la demande en ligne', 'Garder la confirmation de dépôt', 'Vérifier le document provisoire', 'Retirer la carte'], pieces: ['Titre actuel', 'Code e-photo', DOM, 'Timbre fiscal si demandé'], portails: ['anef'], contacts: ['pref', 'mjd'],
    attention: 'Protection subsidiaire : déposer entre 4 et 2 mois avant la fin du titre.', refus: 'Recours gracieux auprès du préfet, puis Défenseur des droits en cas de blocage.' },
  { code: 'titre-voyage', theme: 'sejour', titre: 'Titre de voyage', pour: "Personne réfugiée, apatride ou sous protection subsidiaire qui veut voyager.", fiche: 'F15401', fiches: [{ id: 'F2689', nom: 'Protection subsidiaire' }],
    etapes: ['Préparer les pièces', 'Déposer la demande sur le site ANEF', 'Retirer le titre'], pieces: ['Carte de résident ou de séjour valide', DOM, "Preuve de la protection de l'Ofpra", "Photos d'identité ou code e-photo"], portails: ['anef'], contacts: ['pref'] },
  { code: 'ofpra-acte', theme: 'sejour', titre: "Acte de naissance ou de mariage de l'Ofpra", pour: 'Personne réfugiée, apatride ou sous protection subsidiaire.', fiche: 'R63676',
    etapes: ['Préparer le numéro Ofpra', "Demander l'acte en ligne", 'Suivre la demande'], pieces: ["Numéro Ofpra à 9 chiffres (sur les courriers de l'Ofpra)"], portails: ['ofpra'], attention: "Possible seulement après la délivrance des premiers actes par l'Ofpra. Service gratuit." },
  { code: 'reunification', theme: 'sejour', titre: 'Réunification familiale', pour: 'Famille d’une personne réfugiée, apatride ou sous protection subsidiaire.', fiche: 'F35158',
    etapes: ['Vérifier que la famille a été déclarée à l’Ofpra lors de la demande d’asile', 'Lister les pièces avec France-Visas', 'La famille dépose les demandes de visa', 'Suivre la réponse du consulat', "Demander les titres de séjour après l'arrivée"], pieces: ["Décision de protection de l'Ofpra", "Actes d'état civil de la famille", 'Titre de séjour'], portails: ['visas', 'anef'], contacts: ['ofii', 'mjd'],
    refus: "Recours obligatoire à la commission des visas dans les 30 jours, puis tribunal administratif de Nantes dans les 2 mois.", attention: 'Un silence de 2 mois du consulat vaut refus : le délai de 30 jours commence alors.' },
  { code: 'regroupement', theme: 'sejour', titre: 'Regroupement familial', pour: 'Personne en séjour régulier depuis au moins 18 mois, hors protection de l’Ofpra.', fiche: 'F11166',
    etapes: ['Vérifier ressources et logement', 'Remplir le formulaire', "Déposer le dossier à l'Ofii", 'Préparer les visites et contrôles', 'Suivre la décision'], pieces: ['Titre de séjour', "Actes d'état civil", 'Ressources des 12 derniers mois', 'Justificatifs du logement'], cerfa: ['11436'], contacts: ['ofii', 'mjd'],
    reponse: { jours: 182, texte: 'Décision sous 6 mois. Sans réponse après 6 mois, la demande est refusée.' }, refus: 'Recours devant le préfet ou le ministre de l’Intérieur, ou devant le tribunal.' },
  { code: 'naturalisation', theme: 'sejour', titre: 'Naturalisation', pour: '5 ans de résidence en principe. Aucune durée minimale pour une personne réfugiée.', fiche: 'F2213', fiches: [{ id: 'F39426', nom: "L'examen civique (40 questions)" }],
    etapes: ["Réussir l'examen civique", "Obtenir l'attestation de niveau de français", 'Constituer le dossier', 'Déposer la demande en ligne', "Préparer l'entretien en préfecture"], pieces: ['Timbre fiscal de 255 €', 'Titre de séjour', "Actes d'état civil", DOM, 'Ressources et impôts', 'Attestation de français', "Attestation de réussite à l'examen civique"], portails: ['anef'], cerfa: ['12753'], contacts: ['pref'] },
  { code: 'dcem', theme: 'sejour', titre: "Document de circulation d'un enfant (DCEM)", pour: 'Enfant étranger mineur qui voyage puis revient en France.', fiche: 'F2718',
    etapes: ['Préparer les pièces', 'Le parent dépose la demande en ligne', 'Acheter le timbre fiscal', 'Retirer le document'], pieces: ['Titre de séjour du parent', "Passeport du parent et de l'enfant", "Acte de naissance de l'enfant", "Certificat de scolarité", 'Timbre fiscal de 50 €', 'Code e-photo'], portails: ['anef'], contacts: ['pref'], attention: "La confirmation de dépôt ne permet pas à l'enfant de voyager." },
  { code: 'cir', theme: 'sejour', titre: "Contrat d'intégration républicaine", pour: "Personne étrangère qui s'installe durablement en France.", fiche: 'F17048',
    etapes: ["Aller à l'entretien de l'Ofii", 'Passer le test de français', 'Suivre la formation civique', 'Suivre la formation de français si elle est prescrite', 'Garder les attestations'], pieces: ["Convocation de l'Ofii", 'Titre de séjour'], contacts: ['ofii'], attention: 'Vérifier que les cours prescrits ne tombent pas en même temps que la formation Triptik.' },

  { code: 'france-travail', theme: 'emploi', titre: 'Inscription à France Travail', pour: "Personne qui cherche un emploi et peut travailler en France.", fiche: 'F1636',
    etapes: ["S'inscrire en ligne", 'Envoyer les documents', 'Aller au premier entretien', "Noter l'actualisation de chaque mois"], pieces: ['Carte vitale', 'Titre de séjour autorisant à travailler', 'CV', RIB, "Attestations d'employeur s'il y en a"], portails: ['ft'], contacts: ['ft1', 'ft2', 'ml'] },
  { code: 'diplome', theme: 'emploi', titre: "Reconnaissance d'un diplôme étranger", pour: "Diplôme obtenu hors de France.", fiche: 'F463',
    etapes: ['Créer le compte Enic-Naric', 'Déposer les diplômes et traductions', "Recevoir l'attestation par mail"], pieces: ['Diplômes', 'Traductions si demandées', "Pièce d'identité", 'Preuve de la protection, pour la gratuité'], portails: ['diplome'],
    reponse: { jours: 182, texte: 'Réponse sous 4 à 6 mois.' }, attention: "120 €, mais gratuit pour une personne réfugiée ou en demande d'asile." },
  { code: 'permis', theme: 'emploi', titre: "Échange d'un permis étranger", pour: 'Permis obtenu hors Europe. Une personne protégée par l’Ofpra a une liste de pièces à part : voir la fiche.', fiche: 'F1460',
    etapes: ['Vérifier que le pays est sur la liste', "Déposer la demande avant la date limite", 'Envoyer le permis original quand il est demandé', "Télécharger l'attestation de dépôt"], pieces: ['Permis étranger', 'Traduction officielle si besoin', 'Titre de séjour', DOM, 'Code e-photo'], portails: ['permis'], attention: "À demander dans l'année qui suit la remise du premier titre de séjour. Règles propres aux personnes réfugiées : voir la fiche." },

  { code: 'compte-bancaire', theme: 'argent', titre: 'Droit au compte bancaire', pour: "Personne sans compte, après le refus d'une banque.", fiche: 'F2417',
    etapes: ['Demander une ouverture de compte par écrit', "Garder la lettre de refus ou la preuve de dépôt", 'Déposer la demande à la Banque de France', 'Aller à la banque désignée'], pieces: ["Pièce d'identité en cours de validité", 'Justificatif de domicile de moins de 3 mois', 'Lettre de refus, ou preuve de demande de plus de 15 jours', "Déclaration sur l'honneur : aucun compte"], portails: ['bdf'], contacts: ['bdf'],
    reponse: { jours: 5, texte: 'La Banque de France désigne une banque sous 1 jour ouvré après réception du dossier.' }, attention: 'Sans réponse de la banque après 15 jours, c’est un refus.' },
  { code: 'surendettement', theme: 'argent', titre: 'Dossier de surendettement', pour: 'Personne qui ne peut plus payer ses dettes.', fiche: 'F134',
    etapes: ['Remplir la déclaration', 'Écrire la lettre qui explique la situation', 'Vérifier le dossier avec la Banque de France', 'Le déposer', 'Suivre la décision'], pieces: ["Justificatif d'identité", 'Ressources et dépenses', 'Liste des dettes', 'Lettre signée'], portails: ['bdf'], contacts: ['bdf', 'ccas'],
    reponse: { jours: 91, texte: '3 mois pour dire si le dossier est recevable.' }, attention: 'Continuer à payer le loyer et les dépenses courantes pendant l’examen.' },
  { code: 'impots', theme: 'argent', titre: 'Déclaration de revenus', pour: "Toute personne qui réside en France, même sans revenu : l'avis sert pour la plupart des aides.", fiche: 'F359',
    etapes: ["Vérifier si la personne a déjà un numéro fiscal", 'Déclarer en ligne ou sur papier', "Garder l'avis d'impôt"], pieces: ['Justificatifs de revenus', ID, RIB], portails: ['impots'], contacts: ['fs1', 'fs2'], attention: 'La date limite change chaque année : voir la fiche.' },
  { code: 'cheque-energie', theme: 'argent', titre: 'Chèque énergie', pour: "Foyer modeste, pour payer l'électricité, le gaz ou le chauffage.", fiche: 'F33667',
    etapes: ["Vérifier l'éligibilité", 'Demander le chèque si besoin', "L'utiliser ou l'envoyer au fournisseur"], pieces: ["Avis d'impôt", "Facture ou contrat d'électricité"], portails: ['energie'] },
];
export const demarche = (code: string) => DEMARCHES.find((d) => d.code === code);

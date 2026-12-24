import { describe, expect, it } from 'vitest';
import { calculerAnnonce, calculerEtat, type Entree } from '@/lib/relance';
import { instantParis } from '@/lib/dates';
import type { Contact, Delais } from '@/lib/types';

const delais: Delais = { premier_appel: 2, sms_puis_appel: 2, appel_puis_relance: 2, relance_puis_prescripteur: 2, prescripteur_relance: 3, prescripteur_abandon: 3, convocation_relance: 2, rappel_evaluation: 2, annonce_relance: 2, purge_apres: 30 };
const t = (jour: string, h = '10:00') => instantParis(jour, h);
let n = 0;
const k = (jour: string, x: Partial<Contact>, h = '10:00'): Contact => ({ id: String(++n), candidat_id: 'c', prescripteur_id: null, journal_id: null, cible: 'candidat', sens: 'sortant', canal: 'appel', modele: null, resultat: null, texte: '', note: '', statut_envoi: null, quand: t(jour, h), par: null, annule_le: null, ...x });
const appelKo = (j: string, h?: string) => k(j, { resultat: 'ne_repond_pas' }, h);
const sms = (j: string, modele = 'sms_apres_appel') => k(j, { canal: 'sms', modele });
const presc = (j: string, canal: Contact['canal'] = 'mail') => k(j, { canal, cible: 'prescripteur' });
const calc = (jour: string, contacts: Contact[], c: Partial<Entree['candidat']> = {}, e: Partial<Entree> = {}, h = '11:00') => calculerEtat({
  candidat: { etape: contacts.length ? 'a_rappeler' : 'a_appeler', rappel_le: null, creneau_choisi_le: null, ne_plus_contacter: false, telephone: '+33639980001', email: '', cree_le: t('2027-01-04'), ...c },
  creneau: null, prescripteur: { telephone: '+33639981201', email: 'p@exemple.test' }, contacts, delais, maintenant: new Date(t(jour, h)), ...e });
const bref = (e: ReturnType<typeof calc>) => [e.compteur, e.action?.cible, e.action?.canal, e.echeance, e.retard];

describe('candidat qui ne répond jamais (4 janvier 2027 = lundi)', () => {
  const s: Contact[] = [];
  it('nouveau : à contacter, appel sous 2 jours ouvrés', () => {
    expect(bref(calc('2027-01-04', []))).toEqual(['a_contacter', 'candidat', 'appel', '2027-01-06', 0]);
    expect(calc('2027-01-08', []).retard).toBe(2);
  });
  it("appel sans réponse : SMS le jour même", () => {
    s.push(appelKo('2027-01-04'));
    expect(bref(calc('2027-01-04', s))).toEqual(['a_relancer', 'candidat', 'sms', '2027-01-04', 0]);
    expect(calc('2027-01-04', s).action?.modele).toBe('sms_apres_appel');
  });
  it('SMS sans réponse depuis 2 jours : deuxième appel', () => {
    s.push(sms('2027-01-04'));
    expect(bref(calc('2027-01-05', s))).toEqual(['en_attente', 'candidat', 'appel', '2027-01-06', 0]);
    expect(bref(calc('2027-01-06', s))).toEqual(['a_relancer', 'candidat', 'appel', '2027-01-06', 0]);
  });
  it('2 jours après : relance SMS', () => {
    s.push(appelKo('2027-01-06'));
    expect(calc('2027-01-07', s).compteur).toBe('en_attente');
    expect(bref(calc('2027-01-08', s))).toEqual(['a_relancer', 'candidat', 'sms', '2027-01-08', 0]);
    expect(calc('2027-01-08', s).action?.modele).toBe('relance');
  });
  it('2 jours ouvrés après (week-end sauté) : mail au prescripteur', () => {
    s.push(sms('2027-01-08', 'relance'));
    expect(calc('2027-01-11', s).compteur).toBe('en_attente');
    expect(bref(calc('2027-01-12', s))).toEqual(['prescripteur', 'prescripteur', 'mail', '2027-01-12', 0]);
  });
  it("3 jours après : relance du prescripteur par l'autre canal", () => {
    s.push(presc('2027-01-12'));
    expect(calc('2027-01-14', s).compteur).toBe('en_attente');
    expect(bref(calc('2027-01-15', s))).toEqual(['prescripteur', 'prescripteur', 'sms', '2027-01-15', 0]);
  });
  it('3 jours après : proposer « Injoignable »', () => {
    s.push(presc('2027-01-15', 'sms'));
    const e = calc('2027-01-20', s);
    expect([e.compteur, e.action?.type]).toEqual(['prescripteur', 'sortie']);
  });
  it('une réponse du prescripteur arrête tout et ramène au candidat', () => {
    const e = calc('2027-01-20', [...s, k('2027-01-19', { sens: 'entrant', cible: 'prescripteur', canal: 'mail', resultat: 'autre' })]);
    expect(bref(e).slice(0, 3)).toEqual(['a_relancer', 'candidat', 'appel']);
  });
});

describe('exceptions', () => {
  it('le rappel choisi par Justine passe avant la règle', () => {
    const c = [appelKo('2027-01-04'), sms('2027-01-04')];
    expect(bref(calc('2027-01-07', c, { rappel_le: t('2027-01-12') }))).toEqual(['en_attente', 'candidat', 'appel', '2027-01-12', 0]);
    expect(calc('2027-01-12', c, { rappel_le: t('2027-01-12') }).compteur).toBe('a_relancer');
  });
  it('toute réponse arrête les relances', () => {
    const c = [appelKo('2027-01-04'), sms('2027-01-04')];
    expect(calc('2027-01-05', [...c, k('2027-01-05', { sens: 'entrant', canal: 'sms', resultat: 'oui' })]).raison).toContain('OUI');
    expect(calc('2027-01-05', [...c, k('2027-01-05', { sens: 'entrant', canal: 'sms', resultat: 'non' })]).action?.type).toBe('sortie');
  });
  it('un numéro fixe ne propose jamais de SMS', () => {
    const f = { telephone: '+33199003344' };
    expect(calc('2027-01-06', [appelKo('2027-01-04')], f).action?.canal).toBe('appel');
    expect(calc('2027-01-08', [appelKo('2027-01-04'), appelKo('2027-01-06')], f).action?.cible).toBe('prescripteur');
    expect(calc('2027-01-04', [appelKo('2027-01-04')], { ...f, email: 'a@exemple.test' }).action?.canal).toBe('mail');
  });
  it('prescripteur sans mail : SMS, et sans rien : décision de Justine', () => {
    const c = [appelKo('2027-01-04'), sms('2027-01-04'), appelKo('2027-01-06'), sms('2027-01-08', 'relance')];
    expect(calc('2027-01-12', c, {}, { prescripteur: { telephone: '+33639981201', email: '' } }).action?.canal).toBe('sms');
    expect(calc('2027-01-12', c, {}, { prescripteur: { telephone: '+33199001122', email: '' } }).action?.canal).toBe('appel');
    expect(calc('2027-01-12', c, {}, { prescripteur: null }).action?.type).toBe('sortie');
  });
  it('après 19h ou le week-end, le SMS est reporté au prochain jour ouvré', () => {
    expect(calc('2027-01-08', [appelKo('2027-01-08', '19:30')], {}, {}, '19:45').echeance).toBe('2027-01-11');
    expect(calc('2027-01-09', [appelKo('2027-01-09')]).echeance).toBe('2027-01-11');
  });
  it('un contact annulé ne compte plus ; un échec relance', () => {
    expect(calc('2027-01-04', [{ ...appelKo('2027-01-04'), annule_le: t('2027-01-04') }], { etape: 'a_appeler' }).compteur).toBe('a_contacter');
    expect(calc('2027-01-04', [appelKo('2027-01-04'), { ...sms('2027-01-04'), statut_envoi: 'echec' }]).raison).toContain("n'est pas arrivé");
  });
  it('sans téléphone ni mail, on passe par le prescripteur', () => {
    const e = calc('2027-01-04', [], { telephone: '' });
    expect([e.compteur, e.action?.cible]).toEqual(['a_contacter', 'prescripteur']);
  });
  it('question au prescripteur : compteur prescripteur, puis attente', () => {
    const q = [k('2027-01-04', { resultat: 'prescripteur' })];
    expect(calc('2027-01-04', q, { etape: 'attente_prescripteur' }).compteur).toBe('prescripteur');
    expect(calc('2027-01-05', [...q, presc('2027-01-04')], { etape: 'attente_prescripteur' }).compteur).toBe('en_attente');
  });
  it('sorti, évalué ou intégré : plus dans aucun compteur', () => {
    for (const etape of ['sorti', 'evalue', 'integre', 'liste_attente'] as const) expect(calc('2027-01-04', [], { etape }).compteur).toBeNull();
  });
});

describe("rendez-vous d'évaluation le mercredi 10 février 2027", () => {
  const rdv = { creneau: t('2027-02-10', '09:00') }, c = { etape: 'convoque' as const, creneau_choisi_le: t('2027-02-01', '09:59') };
  const ok = k('2027-02-01', { resultat: 'disponible' }), conv = k('2027-02-01', { canal: 'sms', modele: 'convocation' }, '10:01');
  it('convocation à envoyer, puis attente, puis relance à 2 jours', () => {
    expect(calc('2027-02-01', [ok], c, rdv).action?.modele).toBe('convocation');
    expect(calc('2027-02-02', [ok, conv], c, rdv).compteur).toBe('en_attente');
    expect(bref(calc('2027-02-03', [ok, conv], c, rdv))).toEqual(['a_relancer', 'candidat', 'sms', '2027-02-03', 0]);
  });
  it('SMS de rappel 2 jours avant, puis appel la veille sans confirmation', () => {
    const l = [ok, conv, k('2027-02-03', { canal: 'sms', modele: 'rappel_evaluation' })];
    expect(calc('2027-02-05', l, c, rdv).compteur).toBe('en_attente');
    expect(calc('2027-02-08', l, c, rdv).action?.canal).toBe('sms');
    const l2 = [...l, k('2027-02-08', { canal: 'sms', modele: 'rappel_evaluation' })];
    expect(calc('2027-02-08', l2, c, rdv).compteur).toBe('en_attente');
    expect(bref(calc('2027-02-09', l2, c, rdv))).toEqual(['a_relancer', 'candidat', 'appel', '2027-02-09', 0]);
  });
  it('confirmé : reste confirmé, avec le rappel à 2 jours seulement', () => {
    const l = [ok, conv, k('2027-02-02', { sens: 'entrant', canal: 'sms', resultat: 'oui' })], cc = { ...c, etape: 'convocation_confirmee' as const };
    expect([calc('2027-02-03', l, cc, rdv).compteur, calc('2027-02-03', l, cc, rdv).du]).toEqual(['confirme', false]);
    expect(calc('2027-02-08', l, cc, rdv)).toMatchObject({ compteur: 'confirme', du: true });
    expect(calc('2027-02-09', [...l, k('2027-02-08', { canal: 'sms', modele: 'rappel_evaluation' })], cc, rdv).action).toBeNull();
    expect(calc('2027-02-10', l, cc, rdv, '12:00').action?.type).toBe('presence');
  });
  it('absent : revient dans « À relancer »', () => {
    expect(calc('2027-02-10', [ok, conv, k('2027-02-10', { sens: 'entrant', canal: 'autre', resultat: 'absent' })]).compteur).toBe('a_relancer');
  });
});

it('annonce du résultat : à envoyer, attente, relance, réponse, rentrée', () => {
  const ev = { decision: 'a1', decision_validee_le: t('2027-02-22') } as never, c = {} as never;
  const a = (j: string, l: Contact[]) => calculerAnnonce(c, ev, l, delais, new Date(t(j)));
  const i = k('2027-02-22', { canal: 'sms', modele: 'integration' }, '11:00');
  expect(a('2027-02-22', [])).toMatchObject({ candidat: 'a_envoyer', prescripteur: 'a_envoyer' });
  expect(a('2027-02-23', [i])?.candidat).toBe('attente');
  expect(a('2027-02-24', [i])?.candidat).toBe('a_relancer');
  expect(a('2027-02-24', [i, k('2027-02-23', { sens: 'entrant', resultat: 'oui' })])).toMatchObject({ candidat: 'repondu', rentree: 'a_envoyer' });
});

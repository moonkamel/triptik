import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { CERFA, CONTACTS, DEMARCHES, demarche, empreinteConnue, PORTAILS } from '@/lib/social/catalogue';
import { CHAMPS, remplir } from '@/lib/social/cerfa';
import { aVenir, finConservation, taches } from '@/lib/social/journee';
import { aCompleter, composerLettre, LETTRES } from '@/lib/social/lettres';
import type { Demarche, Dossier, Evenement } from '@/lib/social/types';
import { vigilance } from '@/lib/social/vigilance';

const M = new Date('2027-03-10T09:00:00Z');
const dos = (x: Partial<Dossier> = {}): Dossier => ({ id: 'd', groupe_id: 'g', candidat_id: null, prenom: 'Test', nom: 'FICTIF', telephone: '', email: '', informe_le: '2027-01-01', statut: 'actif', clos_le: null, objectifs: [], mandat_fin: null, dernier_contact: '2027-03-08', version: 1, cree_le: '2027-01-01', ...x });
const dem = (x: Partial<Demarche> = {}): Demarche => ({ id: 'x', dossier_id: 'd', code: 'rsa', titre: 'RSA', etat: 'a_preparer', fait: [], echeance: null, deposee_le: null, finie_le: null, note: '', version: 1, cree_le: '2027-01-01', ...x });
const evt = (x: Partial<Evenement> = {}): Evenement => ({ id: 'e', dossier_id: 'd', type: 'rdv', quand: '2027-03-10T13:00:00Z', texte: '', fait: false, version: 1, cree_le: '2027-01-01', ...x });
const t = (d: Dossier[], x: Demarche[] = [], e: Evenement[] = []) => taches(d, x, e, M).map((k) => `${k.ton} ${k.titre}`);

describe('ma journée', () => {
  it('rien à faire quand tout va bien', () => expect(t([dos()], [dem({ echeance: '2027-04-30' })])).toEqual([]));
  it('échéance dépassée, proche, lointaine', () => {
    expect(t([dos()], [dem({ echeance: '2027-03-09' })])).toEqual(['rouge RSA']); expect(t([dos()], [dem({ echeance: '2027-03-10' })])).toEqual(['orange RSA']);
    expect(t([dos()], [dem({ echeance: '2027-03-17' })])).toEqual(['orange RSA']); expect(t([dos()], [dem({ echeance: '2027-03-18' })])).toEqual([]);
    expect(t([dos()], [dem({ etat: 'deposee', echeance: '2027-03-01' })])).toEqual(['rouge RSA : réponse à relancer']);
  });
  it('une démarche finie ou abandonnée ne revient pas', () => expect(t([dos()], [dem({ etat: 'finie', echeance: '2027-01-01' }), dem({ etat: 'abandonnee', echeance: '2027-01-01' })])).toEqual([]));
  it('bloquée', () => expect(t([dos()], [dem({ etat: 'bloquee' })])).toEqual(['orange RSA : bloquée']));
  it('sans nouvelles au 30e jour, sauf rendez-vous déjà prévu', () => {
    expect(t([dos({ dernier_contact: '2027-02-09' })])).toEqual([]); // 29 jours
    expect(t([dos({ dernier_contact: '2027-02-08' })])).toEqual(['orange Prendre des nouvelles']);
    expect(t([dos({ dernier_contact: '2027-02-08' })], [], [evt({ quand: '2027-03-12T09:00:00Z' })])).toEqual([]);
  });
  it('rendez-vous du jour à l’heure de Paris, puis à confirmer', () => { expect(t([dos()], [], [evt()])).toEqual(['bleu Rendez-vous à 14h']); expect(t([dos()], [], [evt({ quand: '2027-03-09T13:00:00Z' })])[0]).toMatch(/a-t-il eu lieu/); });
  it('mandat', () => { expect(t([dos({ mandat_fin: '2027-04-09' })])).toEqual(['orange Mandat Aidants Connect à renouveler']); expect(t([dos({ mandat_fin: '2027-04-10' })])).toEqual([]); expect(t([dos({ mandat_fin: '2027-03-09' })])).toEqual(['rouge Mandat Aidants Connect terminé']); });
  it('deux ans après le dernier contact : à supprimer, même clos, et rien d’autre', () => { for (const statut of ['actif', 'clos'] as const) expect(t([dos({ dernier_contact: '2025-03-10', statut })], [dem({ echeance: '2025-01-01' })])).toEqual(['rouge Dossier à supprimer']); expect(finConservation(dos({ dernier_contact: '2028-02-29' }))).toBe('2030-02-28'); });
  it('un dossier clos ne remonte pas', () => expect(t([dos({ statut: 'clos', dernier_contact: '2026-12-01' })], [dem({ echeance: '2027-01-01' })], [evt()])).toEqual([]));
  it('à venir : demain à 14 jours', () => expect(aVenir([dos()], [dem({ echeance: '2027-03-11' }), dem({ echeance: '2027-03-24' }), dem({ echeance: '2027-03-25' })], [evt(), evt({ quand: '2027-03-11T08:00:00Z' })], M).map((x) => x.jour)).toEqual(['2027-03-11', '2027-03-11', '2027-03-24']));
});
describe('catalogue', () => {
  it('codes uniques, renvois tous valides', () => {
    expect(new Set(DEMARCHES.map((d) => d.code)).size).toBe(DEMARCHES.length);
    for (const d of DEMARCHES) { for (const p of d.portails ?? []) expect(PORTAILS[p]).toBeDefined(); for (const c of d.cerfa ?? []) expect(CERFA[c], c).toBeDefined(); for (const c of d.contacts ?? []) expect(CONTACTS[c], c).toBeDefined(); expect(d.etapes.length).toBeGreaterThan(0); }
  });
  it('liens en https, sur des domaines attendus', () => { for (const p of Object.values(PORTAILS)) expect(new URL(p.url).protocol).toBe('https:'); });
  it('handicap et AME : guides seulement', () => expect(DEMARCHES.filter((d) => d.guideSeul).map((d) => d.code).sort()).toEqual(['ame', 'mdph']));
  it('chaque CERFA a une empreinte relue ; les remplissables ont leurs champs', () => { for (const [n, c] of Object.entries(CERFA)) { expect(empreinteConnue(n), n).toMatch(/^[0-9a-f]{16}$/); expect(!!c.remplissable, n).toBe(n in CHAMPS); } });
  it('délais lus sur les fiches', () => { expect(demarche('daho')!.reponse!.jours).toBe(42); expect(demarche('dalo')!.reponse!.jours).toBe(91); expect(demarche('c2s')!.reponse!.jours).toBe(60); });
});
describe('vigilance', () => {
  it.each(['2 85 05 59 512 123 45', 'son mdp : azerty', 'mot de passe Caf'])('bloque : %s', (x) => expect(vigilance(x)?.bloque).toBe(true));
  it.each(['Elle est malade', 'dossier MDPH', 'suivi psychologique'])('prévient : %s', (x) => expect(vigilance(x)?.bloque).toBe(false));
  it.each(['', "Dossier assurance maladie envoyé", 'Complémentaire santé solidaire reçue', 'Appeler au 06 39 98 00 01', 'RDV préfecture le 12/03/2027'])('laisse passer : %s', (x) => expect(vigilance(x)).toBeNull());
});
describe('courriers', () => {
  it('tout est remplacé, le reste est entre crochets', () => { for (const l of LETTRES) { const r = composerLettre(l, { prenom: 'Awa', nom: 'FICTIVE', signataire: 'Justine', date: '10 mars 2027', groupe: 'Session 4', tel_equipe: '' }); expect(r, l.code).not.toMatch(/[{}]|undefined/); } expect(aCompleter('le [date] [x]')).toBe(2); });
});
describe('préremplissage', () => {
  const infos = { nom: 'NGUYỄN-ŁUKASZ', prenom: 'Zoé', telephone: '+33639980001', email: 'zoe@exemple.test', naissance: '1990-02-01', numero: '12', voie: 'rue Fictive', complement: '', codePostal: '59100', commune: 'Roubaix' };
  it('remplit, garde le formulaire modifiable, signale les champs disparus', async () => {
    const d = await PDFDocument.create(), p = d.addPage(), f = d.getForm(); await d.embedFont(StandardFonts.Helvetica);
    for (const n of ['2. Nom de naissance', '2. Date de naissance', '2. telephone portable']) f.createTextField(n).addToPage(p);
    f.getTextField('2. Date de naissance').setMaxLength(8);
    const r = await remplir(await d.save(), '14069', infos), g = (await PDFDocument.load(r.pdf)).getForm();
    expect(g.getTextField('2. Nom de naissance').getText()).toBe('NGUYEN-LUKASZ'); expect(g.getTextField('2. Date de naissance').getText()).toBe('01021990'); expect(g.getTextField('2. telephone portable').getText()).toBe('0639980001');
    expect(r.remplis).toBe(3); expect(r.manques).toContain('2. Prenom(s)');
  });
});

import { messageDepot, nouveauJeton, piecesPossibles, sansDouble } from '@/lib/social/depot';
import type { Document } from '@/lib/social/types';
import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { CERFA, CONTACTS, DEMARCHES, demarche, empreinteConnue, PORTAILS } from '@/lib/social/catalogue';
import { ECRITS, estRemplissable, INFOS_VIDES, remplir } from '@/lib/social/cerfa';
import { demandes, documents, messagePapiers, mots, noterEnvoi, phase, reference } from '@/lib/social/demande';
import { assembler, lignes } from '@/lib/social/imprimer';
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
  it('chaque CERFA a une empreinte relue ; les remplissables ont leurs champs', () => { for (const [n, c] of Object.entries(CERFA)) { expect(empreinteConnue(n), n).toMatch(/^[0-9a-f]{16}$/); expect(!!c.remplissable, n).toBe(estRemplissable(n)); } });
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
  const infos = { ...INFOS_VIDES, civilite: 'F' as const, lieuNaissance: 'Ville Inventée', paysNaissance: 'Pays Fictif', nationalite: 'Fictive', nom: 'NGUYỄN-ŁUKASZ', prenom: 'Zoé', telephone: '+33639980001', email: 'zoe@exemple.test', naissance: '1990-02-01', numero: '12', voie: 'rue Fictive', complement: '', codePostal: '59100', commune: 'Roubaix' };
  it('remplit, garde le formulaire modifiable, signale les champs disparus', async () => {
    const d = await PDFDocument.create(), p = d.addPage(), f = d.getForm(); await d.embedFont(StandardFonts.Helvetica);
    for (const n of ['2. Nom de naissance', '2. Date de naissance', '2. telephone portable']) f.createTextField(n).addToPage(p);
    f.getTextField('2. Date de naissance').setMaxLength(8);
    const r = await remplir(await d.save(), '14069', infos), g = (await PDFDocument.load(r.pdf)).getForm();
    expect(g.getTextField('2. Nom de naissance').getText()).toBe('NGUYEN-LUKASZ'); expect(g.getTextField('2. Date de naissance').getText()).toBe('01021990'); expect(g.getTextField('2. telephone portable').getText()).toBe('0639980001');
    expect(r.remplis).toBe(3); expect(r.manques).toContain('2. Prenom(s)');
  });
  it('formulaires sans cases électroniques : tout est écrit, sauf si le formulaire a changé', async () => {
    for (const [n, l] of Object.entries(ECRITS)) {
      const d = await PDFDocument.create(); for (let i = 0; i < 6; i++) d.addPage([595, 842]); const vide = await d.save();
      const r = await remplir(vide, n, infos); expect(r.manques, n).toEqual([]); expect(r.remplis, n).toBeGreaterThan(l.length - 4);
      const c = await remplir(vide, n, infos, false); expect(c.remplis, n).toBe(0); expect(c.manques, n).toEqual(['version']);
      expect((await remplir(vide, n, INFOS_VIDES)).remplis, n).toBe(0);
    }
  });
  it('dossier à imprimer : lettre puis formulaires, sans case modifiable', async () => {
    const d = await PDFDocument.create(), p = d.addPage(), f = d.getForm(); f.createTextField('2. Nom de naissance').addToPage(p);
    const r = await remplir(await d.save(), '14069', infos), t = await PDFDocument.load(await assembler('Bonjour\n\n' + 'mot '.repeat(3000), [r.pdf])); expect(t.getPageCount()).toBeGreaterThan(3); expect(t.getForm().getFields()).toHaveLength(0);
    expect(lignes('aa bb cc\n\ndd', 5, (x) => x.length)).toEqual(['aa bb', 'cc', '', 'dd']);
  });
});
describe('demandes', () => {
  const d = { id: 'd', groupe_id: 'g', prenom: 'awa', nom: 'modèle', telephone: '+33639980001', email: '', statut: 'actif' } as Dossier, x = (c: Partial<Demarche>): Demarche => ({ id: 'x', dossier_id: 'd', code: 'c2s', titre: 'Complémentaire santé solidaire', etat: 'a_preparer', fait: [], echeance: null, deposee_le: null, finie_le: null, note: '', version: 1, cree_le: '2027-01-01', ...c });
  it('une demande est prête quand tous ses papiers sont cochés', () => { expect(phase(x({}))).toBe('preparer'); expect(phase(x({ fait: ['p0', 'p1'] }))).toBe('preparer'); expect(phase(x({ fait: ['p0', 'p1', 'p2'] }))).toBe('prete'); expect(phase(x({ etat: 'deposee' }))).toBe('envoyee'); expect(phase(x({ etat: 'bloquee', fait: ['p0', 'p1', 'p2'] }))).toBe('bloquee'); });
  it('la plus pressée d’abord, sans les dossiers clos ni les demandes finies', () => {
    const l = demandes([d, { ...d, id: 'clos', statut: 'clos' }], [x({ id: 'a' }), x({ id: 'b', echeance: '2027-03-01' }), x({ id: 'c', echeance: '2027-02-01' }), x({ id: 'f', etat: 'finie' }), x({ id: 'k', dossier_id: 'clos' })], new Date('2027-02-11T10:00:00Z'));
    expect(l.map((k) => [k.x.id, k.retard])).toEqual([['c', 10], ['b', 0], ['a', 0]]);
  });
  it('chaque démarche a ses documents, et aucune lettre inconnue', () => { for (const m of DEMARCHES) { const k = documents(m.code); expect(k.lettres.every(Boolean), m.code).toBe(true); expect(k.recours, m.code).not.toBeUndefined(); if (k.contact) expect(CONTACTS[k.contact], m.code).toBeDefined(); } expect(documents('c2s')).toMatchObject({ cerfa: ['12504'], contact: 'cpam' }); });
  it('l’envoi garde la référence, une seule fois', () => { const n = noterEnvoi('Attend un avis', '10/03/2027', 'par courrier', 'AB-12'); expect(n).toBe('Attend un avis\nEnvoyée le 10/03/2027, par courrier.\nRéférence : AB-12'); expect(reference(n)).toBe('AB-12'); const k = noterEnvoi(n, '12/04/2027', 'en ligne', 'CD-34'); expect(reference(k)).toBe('CD-34'); expect(k.match(/Référence/g)).toHaveLength(1); });
  it('la lettre est complète quand tout est saisi, et le message ne nomme pas la démarche', () => {
    const v = mots(x({ fait: ['p0'] }), d, { ...INFOS_VIDES, numero: '12', voie: 'rue Fictive', codePostal: '59100', commune: 'Roubaix' }, { signataire: 'Camille', date: '10/03/2027', tel_equipe: '' }, (j) => j), t = composerLettre(LETTRES.find((l) => l.code === 'envoi')!, v);
    expect(aCompleter(t)).toBe(0); expect(t).toContain('12 rue Fictive\n59100 Roubaix'); expect(t).toContain('6 rue Rémy-Cogghe'); expect(t).toContain('- Avis d'); expect(t).not.toContain('12 derniers mois');
    expect(composerLettre(LETTRES.find((l) => l.code === 'mail-envoi')!, v)).not.toContain('rue Fictive');
    expect(messagePapiers(d, ['RIB'], 'Camille', '')).not.toMatch(/santé|undefined/);
  });
});
describe('lien de dépôt', () => {
  const x = (id: string, code: string, c: Partial<Demarche> = {}): Demarche => ({ id, dossier_id: 'd', code, titre: code, etat: 'a_preparer', fait: [], echeance: null, deposee_le: null, finie_le: null, note: '', version: 1, cree_le: '2027-01-01', ...c });
  it('demande les papiers manquants, jamais la santé, le numéro de sécurité sociale ni un timbre', () => { const l = piecesPossibles(DEMARCHES.filter((m) => m.code !== 'mdph' && m.code !== 'ame').map((m) => x(m.code, m.code))); expect(l.length).toBeGreaterThan(40); expect(l.map((k) => k.t).join('|')).not.toMatch(/vitale|médical|timbre|code e-photo/i); expect(piecesPossibles([x('a', 'c2s', { fait: ['p0'] }), x('b', 'c2s', { etat: 'finie' })]).map((k) => `${k.x}${k.p}`)).toEqual(['ap1', 'ap2']); });
  it('un papier utile à deux démarches est demandé une fois', () => { const l = sansDouble(piecesPossibles([x('a', 'c2s'), x('b', 'c2s')])); expect(l).toHaveLength(3); });
  it('jeton long et jamais répété ; message sans démarche', () => { const j = new Set(Array.from({ length: 200 }, nouveauJeton)); expect(j.size).toBe(200); for (const k of j) expect(k).toMatch(/^[\w-]{43}$/); expect(messageDepot({ prenom: 'awa' } as Dossier, 'https://exemple.test/depot#x', '17/03/2027', 'Camille', '')).toContain('Bonjour Awa'); });
  it('des papiers à vérifier remontent dans la journée', () => { const d = { id: 'd', prenom: 'Awa', nom: 'Modèle', statut: 'actif', dernier_contact: '2027-03-09', mandat_fin: null } as unknown as Dossier, p = (valide: boolean) => ({ id: 'k', dossier_id: 'd', valide, recu_le: '2027-03-10T09:00:00Z' }) as Document, m = new Date('2027-03-10T10:00:00Z'); expect(taches([d], [], [], m, [p(false)]).map((k) => k.titre)).toEqual(['Un papier reçu']); expect(taches([d], [], [], m, [p(true)])).toEqual([]); });
});

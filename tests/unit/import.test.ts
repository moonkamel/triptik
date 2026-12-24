import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyser, associer, lireCsv, lireDate, preparerEnvoi, raisonsLocales } from '@/lib/import';
import { afficherTelephone, estMobile, normaliserTelephone } from '@/lib/telephone';

const texte = readFileSync(new URL('../../exemple-tally.csv', import.meta.url), 'utf8');
const lire = (t: string, existants: Parameters<typeof analyser>[3] = []) => {
  const f = lireCsv(t), c = associer(f.entetes);
  return { f, c, l: analyser(f, c, '2027-03-01', existants) };
};

describe('téléphones', () => {
  it.each(['33612345678', '612345678', '06 12 34 56 78', '+33612345678', '0033 6 12 34 56 78', '+33 (0)6.12.34.56.78'])('%s', (x) => expect(normaliserTelephone(x)).toBe('+33612345678'));
  it.each(['', '-', ' – '])('vide : « %s »', (x) => expect(normaliserTelephone(x)).toBe(''));
  it.each(['12', '3,36E+10', 'abc', '0012345'])('illisible : %s', (x) => expect(normaliserTelephone(x)).toBeNull());
  it('fixe, mobile et étranger', () => {
    expect(['+33199001122', '+33320000000', '+33900000000', '+33639980000', '+33700000000', '+32470000000', ''].map(estMobile)).toEqual([false, false, false, true, true, true, false]);
    expect(afficherTelephone('+33639980001')).toBe('06 39 98 00 01');
  });
});

describe('fichier exemple', () => {
  const { f, c, l } = lire(texte);
  it('lit 40 lignes malgré les retours à la ligne et le BOM', () => { expect(f.lignes).toHaveLength(40); expect(c.manquantes).toEqual([]); expect(c.inconnues).toEqual([]); });
  it('repère les doublons et les doutes', () => {
    expect(l[37].etat).toBe('connu'); expect(l[38].etat).toBe('doute'); expect(l[39].etat).toBe('doute');
    expect(l.filter((x) => x.etat === 'nouveau')).toHaveLength(37);
  });
  it('signale les dossiers à regarder, avec la raison en local', () => {
    expect(l[7].raisons).toEqual(['Mineur(e) à la date de rentrée']); expect(l[9].raisons).toEqual(['Statut « Autre »']); expect(l[32].raisons).toEqual(["Nationalité de l'Union européenne"]);
    expect(l[19].raisons).toEqual(["Demandeur d'asile"]); expect(l[4].raisons).toEqual(['Protection temporaire']); expect(l[21].raisons).toEqual(['Statut administratif vide']);
    expect(l.filter((x) => x.raisons.length)).toHaveLength(6);
  });
  it("n'envoie aucune donnée interdite", () => {
    const envoi = JSON.stringify(preparerEnvoi(l, new Set([39, 40])));
    for (const mot of ['document-secret', 'exemple.test/document', 'Inventée', 'Réfugié', 'Protection', 'Roumaine', 'Érythréenne', 'Afghane', 'RSA', 'Mineur', 'asile', '14/06/2010', '12/03/2024', 'travailler', '59100', 'renouvellement'])
      expect(envoi).not.toContain(mot);
    expect(Object.keys(preparerEnvoi(l, new Set())[0]).sort()).toEqual(['civilite', 'dossier_a_verifier', 'email', 'inscrit_le', 'nom', 'nouvelle_personne', 'prenom', 'prescripteur', 'referent', 'tally_id', 'telephone', 'ville']);
  });
  it('réimport : zéro nouveau, zéro doute si tout a été gardé', () => {
    const existants = preparerEnvoi(l, new Set([39, 40]));
    expect(lire(texte, existants).l.every((x) => x.etat === 'connu')).toBe(true);
  });
  it('référent distinct du correspondant, « - » vaut vide', () => {
    expect(l[12].donnees.referent).toMatchObject({ nom: 'Blondel', telephone: '+33639981210' });
    expect(l[0].donnees.referent).toBeNull(); expect(l[24].donnees.ville).toBe(''); expect(l[17].donnees.telephone).toBe('');
  });
});

describe('formats', () => {
  it('point-virgule, ordre, accents et casse différents', () => {
    const { l, c } = lire('TELEPHONE;prénom;NOM;Date de naissance;Pointure\n0612345678;Ana;Test;01/01/1990;38');
    expect(l[0].donnees).toMatchObject({ telephone: '+33612345678', nom: 'Test', prenom: 'Ana' });
    expect(c.inconnues).toEqual(['Pointure']); expect(c.ignorees).toEqual(['Date de naissance']); expect(c.manquantes).toContain('structure');
  });
  it('correspondance mémorisée, mais jamais vers une colonne interdite', () => {
    expect(associer(['Portable', 'Nom', 'Prénom'], { telephone: 'portable' }).corr.telephone).toBe(0);
    expect(associer(['Date de naissance'], { telephone: 'date de naissance' }).corr.telephone).toBeUndefined();
  });
  it('dates', () => { expect(lireDate('14/06/2010')?.slice(0, 10)).toBe('2010-06-14'); expect(lireDate('31/02/2010')).toBeNull(); });
  it('majorité le jour de la rentrée', () => {
    expect(raisonsLocales({ naissance: '01/03/2009', aStatut: false }, '2027-03-01')).toEqual([]);
    expect(raisonsLocales({ naissance: '02/03/2009', aStatut: false }, '2027-03-01')).toHaveLength(1);
  });
});

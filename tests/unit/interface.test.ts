import { describe, expect, it } from 'vitest';
import { comprendre } from '../../src/lib/social/phrase';
import { agendaIcs, deplacer, lundi, messageReport, semaine, voisin } from '../../src/lib/social/semaine';
import { etatDemarche, prochaine, prochainRdv } from '../../src/lib/social/parcours';
import { composerRapport, masque, type ChiffresSuivi } from '../../src/lib/social/rapport';
import type { Demarche, Dossier, Evenement } from '../../src/lib/social/types';

const M = new Date('2027-03-10T09:00:00Z'); // mercredi, 10h à Paris
const P = [['1', 'Awa', 'Modèle'], ['2', 'Dalia', 'Exemple'], ['3', 'Élodie', 'Ben Témoin'], ['4', 'Awa', 'Fictif'], ['5', 'Zoé', 'Essai']].map(([id, prenom, nom]) => ({ id, prenom, nom }));
const lire = (t: string, m = M) => { const r = comprendre(t, P, m); return r && { type: r.type, qui: r.personnes.map((p) => p.id).join(), jour: r.jour, heure: r.heure, texte: r.texte, manque: r.manque }; };
describe('barre : comprendre une phrase', () => {
  it.each([
    ['rdv Awa Modèle jeudi 14h30', { type: 'rdv', qui: '1', jour: '2027-03-11', heure: '14h30', texte: '', manque: [] }],
    ['RDV avec elodie le 16/03 à 9h pour la Caf', { type: 'rdv', qui: '3', jour: '2027-03-16', heure: '9h', texte: 'Pour la Caf', manque: [] }],
    ['rendez-vous Dalia demain 14:05', { type: 'rdv', qui: '2', jour: '2027-03-11', heure: '14h05', texte: '', manque: [] }],
    ['Dalia rdv mercredi 9h', { type: 'rdv', qui: '2', jour: '2027-03-17', heure: '9h', texte: '', manque: [] }],
    ['rdv Dalia mercredi 15h', { type: 'rdv', qui: '2', jour: '2027-03-10', heure: '15h', texte: '', manque: [] }],
    ['rdv Zoé 1er avril 10 h 15', { type: 'rdv', qui: '5', jour: '2027-04-01', heure: '10h15', texte: '', manque: [] }],
    ['rdv Zoé 3 février 10h', { type: 'rdv', qui: '5', jour: '2028-02-03', heure: '10h', texte: '', manque: [] }],
    ['appel Dalia, tout va bien', { type: 'appel', qui: '2', jour: '2027-03-10', heure: null, texte: 'Tout va bien', manque: [] }],
    ['appel Dalia lundi : avis d’imposition demandé', { type: 'appel', qui: '2', jour: '2027-03-08', heure: null, texte: 'Avis d’imposition demandé', manque: [] }],
    ['sms Zoé hier', { type: 'message', qui: '5', jour: '2027-03-09', heure: null, texte: '', manque: [] }],
  ])('%s', (t, x) => expect(lire(t)).toEqual(x));
  it.each([['rdv jeudi 14h', 'Qui ?'], ['rdv Awa jeudi 14h', 'Laquelle de ces personnes ?'], ['rdv Dalia 14h', 'Quel jour ?'], ['rdv Dalia jeudi', 'Quelle heure ?'], ['rdv Dalia hier 14h', 'Ce jour est passé'], ['appel Dalia demain', 'Ce jour est à venir'], ['rdv Dalia 31/02 14h', "Cette date n'existe pas"], ['note Dalia', 'Que faut-il noter ?'], ['appel Dalia 18h', 'Cette heure est à venir']])('%s : %s', (t, m) => expect(lire(t)!.manque).toEqual([m]));
  it('une simple recherche reste une recherche', () => { for (const t of ['Awa', 'logement', '', '06 39 98']) expect(comprendre(t, P, M)).toBeNull(); });
  it('l’heure suit le changement d’heure', () => { expect(comprendre('rdv Dalia 26/03 14h', P, M)!.quand).toBe('2027-03-26T13:00:00.000Z'); expect(comprendre('rdv Dalia 29/03 14h', P, M)!.quand).toBe('2027-03-29T12:00:00.000Z'); });
  it('aucune saisie ne plante', () => { for (const t of ['rdv (', 'rdv 99/99 99h', 'note \\ [', 'rdv 😀 İ jeudi 14h', 'appel ' + 'a'.repeat(5000)]) expect(() => comprendre(t, P, M)).not.toThrow(); });
});
const d = { id: 'd', prenom: 'AWA', nom: 'MODELE', telephone: '+33639980011' } as Dossier, e = (id: string, quand: string, fait = false) => ({ id, dossier_id: 'd', type: 'rdv', quand, fait, texte: 'Objet privé' }) as Evenement;
describe('semaine', () => {
  it('lundi et jours voisins', () => { expect([lundi('2027-03-10'), lundi('2027-03-14'), lundi('2027-03-08')]).toEqual(['2027-03-08', '2027-03-08', '2027-03-08']); expect([voisin('2027-03-12', 1), voisin('2027-03-15', -1)]).toEqual(['2027-03-15', '2027-03-12']); });
  it('le week-end ne se montre que s’il sert', () => { expect(semaine('2027-03-08', [d], [e('a', '2027-03-10T13:30:00Z')]).map((x) => x.rdv.length)).toEqual([0, 0, 1, 0, 0]); expect(semaine('2027-03-08', [d], [e('a', '2027-03-13T13:30:00Z')])).toHaveLength(6); });
  it('déplacer garde l’heure de Paris', () => { expect(deplacer('2027-03-26T13:30:00Z', '2027-03-29')).toBe('2027-03-29T12:30:00.000Z'); });
  it('le message ne dit ni le nom ni l’objet', () => { const m = messageReport(d, '2027-03-12T13:30:00Z', 'Justine', ''); expect(m).toContain('Bonjour Awa'); expect(m).toContain('vendredi 12 mars à 14h30'); expect(m).not.toMatch(/MODELE|Objet/i); });
  it('agenda : prénom seulement', () => { const t = agendaIcs(semaine('2027-03-08', [d], [e('a', '2027-03-10T13:30:00Z')]).flatMap((x) => x.rdv), M); expect(t).toContain('DTSTART:20270310T133000Z\r\n'); expect(t).toContain('SUMMARY:Rendez-vous Awa\r\n'); expect(t).not.toMatch(/MODELE|Objet|3363/i); });
});
describe('parcours', () => {
  const x = (o: object) => ({ id: 'x', code: 'c2s', etat: 'a_preparer', fait: [], echeance: null, cree_le: '1', ...o }) as unknown as Demarche;
  it('étape suivante et papiers', () => { const s = etatDemarche(x({ fait: ['e0', 'p1'] })); expect(s.suivante?.cle).toBe('e1'); expect(s.papiers.filter((p) => !p.fait).map((p) => p.cle)).toEqual(['p0', 'p2']); });
  it('la plus pressée d’abord, bloquée en dernier recours, finie jamais', () => { const l = [x({ id: 'a', etat: 'finie' }), x({ id: 'b' }), x({ id: 'c', echeance: '2027-03-12' }), x({ id: 'd', etat: 'bloquee', echeance: '2027-03-01' })]; expect(prochaine(l)?.x.id).toBe('c'); expect(prochaine([l[3]])?.x.id).toBe('d'); expect(prochaine([l[0]])).toBeNull(); });
  it('prochain rendez-vous', () => expect(prochainRdv([e('a', '2027-03-09T10:00:00.000Z'), e('b', '2027-03-20T10:00:00.000Z'), e('c', '2027-03-12T10:00:00.000Z')], M)?.id).toBe('c'));
});
describe('rapport financeurs', () => {
  const c: ChiffresSuivi = { groupes: [], personnes: 12, rendez_vous: 3, demarches: { en_cours: 8, finies: 4 }, delai_reponse: null, par_demarche: [{ code: 'c2s', dossiers: null }, { code: 'rsa', dossiers: 7 }] };
  it('masque de 1 à 4, garde zéro', () => expect([0, 1, 4, 5].map(masque)).toEqual(['0', 'moins de 5', 'moins de 5', '5']));
  it('aucun petit nombre, aucun délai inventé', () => { const t = composerRapport(c, null, '10/03/2027'); expect(t).toContain('Rendez-vous tenus : moins de 5'); expect(t).toContain('RSA : 7'); expect(t).toContain('Complémentaire santé solidaire : moins de 5'); expect(t).not.toMatch(/Délai|: [1-4]$/m); });
});

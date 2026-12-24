import { describe, expect, it } from 'vitest';
import { accorder, type Commun, type Distant, type Voulu } from '../../src/lib/agenda/accorder';
import { adresseRetour } from '../../src/lib/agenda/retour';
import { deplacer } from '../../src/lib/social/semaine';

const A = '2027-03-11T13:30:00.000Z', B = '2027-03-12T13:30:00.000Z', C = '2027-03-15T08:00:00.000Z', RIEN = { pousser: [], retirer: [], deplacer: [], absents: [] };
const v = (quand: string, x: Partial<Voulu> = {}): Voulu => ({ id: 'x', quand, titre: 't', fixe: false, ...x });
const f = (l: Voulu[], base: string | null, la: Distant | string, remettre?: string[]) => accorder(l, new Map<string, Commun>(base ? [['x', { quand: base, empreinte: 't' }]] : []), new Map([['x', typeof la === 'string' ? { quand: la } : la]]), (t) => t, deplacer, remettre);
describe('accorder les deux agendas', () => {
  it('rien n’a changé, même écrit autrement', () => { expect(f([v(A)], A, A)).toEqual(RIEN); expect(f([v('2027-03-11T14:30:00+01:00')], '2027-03-11 13:30:00+00', A)).toEqual(RIEN); });
  it('nouveau rendez-vous : envoyé', () => expect(f([v(A)], null, null)).toEqual({ ...RIEN, pousser: ['x'] }));
  it('déplacé ici : envoyé', () => expect(f([v(B)], A, A)).toEqual({ ...RIEN, pousser: ['x'] }));
  it('déplacé dans Google : repris ici', () => expect(f([v(A)], A, B)).toEqual({ ...RIEN, deplacer: [{ id: 'x', quand: B }] }));
  it('déplacé des deux côtés : Triptik gagne', () => expect(f([v(B)], A, C)).toEqual({ ...RIEN, pousser: ['x'] }));
  it('supprimé dans Google : on demande, on ne supprime pas', () => { expect(f([v(A)], A, null)).toEqual({ ...RIEN, absents: ['x'] }); expect(f([v(A)], A, null, ['x'])).toEqual({ ...RIEN, pousser: ['x'] }); expect(f([v(B)], A, null).pousser).toEqual(['x']); });
  it('supprimé ici : retiré de Google', () => expect(f([], A, A)).toEqual({ ...RIEN, retirer: ['x'] }));
  it('créneau ou rendez-vous passé : la date de Triptik est remise', () => { expect(f([v(A, { fixe: true })], A, B).pousser).toEqual(['x']); expect(f([v(A, { fixe: true })], A, null).pousser).toEqual(['x']); });
  it('prénom corrigé : titre renvoyé', () => expect(f([v(A, { titre: 'neuf' })], A, A).pousser).toEqual(['x']));
  it('posé sur la journée entière : l’heure de Paris est gardée, même au changement d’heure', () => { expect(f([v(A)], A, { jour: '2027-03-29' }).deplacer).toEqual([{ id: 'x', quand: '2027-03-29T12:30:00.000Z' }]); expect(f([v(A)], A, { jour: '2027-03-11' }).pousser).toEqual(['x']); });
  it('adresse de retour', () => { expect(adresseRetour('localhost:3000')).toBe('http://localhost:3000/api/agenda/retour'); expect(adresseRetour('localhost.pirate.fr')).toMatch(/^https:/); });
});

// Où en est chaque démarche, et quelle est la suite. Fonctions pures, sans jugement sur la personne.
import { demarche } from './catalogue';
import { ouverte, type Demarche, type Evenement } from './types';

export interface Pas { texte: string; fait: boolean; cle: string }
export interface Etat { x: Demarche; etapes: Pas[]; papiers: Pas[]; suivante: Pas | null }
const pas = (l: string[], p: string, fait: string[]): Pas[] => l.map((texte, i) => ({ texte, cle: p + i, fait: fait.includes(p + i) }));
export function etatDemarche(x: Demarche): Etat { const m = demarche(x.code), etapes = pas(m?.etapes ?? [], 'e', x.fait); return { x, etapes, papiers: pas(m?.pieces ?? [], 'p', x.fait), suivante: etapes.find((e) => !e.fait) ?? null }; }
/** Démarches ouvertes, la plus pressée d'abord : échéance, puis ancienneté. */
export const ouvertes = (l: Demarche[]) => l.filter(ouverte).sort((a, b) => (a.echeance ?? '9').localeCompare(b.echeance ?? '9') || a.cree_le.localeCompare(b.cree_le)).map(etatDemarche);
export const prochaine = (l: Demarche[]) => { const o = ouvertes(l); return o.find((e) => e.suivante && e.x.etat !== 'bloquee') ?? o.find((e) => e.suivante) ?? null; };
export const prochainRdv = (l: Evenement[], maintenant: Date) => l.filter((e) => e.type === 'rdv' && !e.fait && e.quand >= maintenant.toISOString()).sort((a, b) => a.quand.localeCompare(b.quand))[0] ?? null;
export const dernierEchange = (l: Evenement[]) => l.filter((e) => e.fait).sort((a, b) => b.quand.localeCompare(a.quand))[0] ?? null;

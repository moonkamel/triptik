// La semaine de rendez-vous, et le fichier agenda. Fonctions pures.
import { dateLongue, heure, instantParis, jourParis, minutesParis, plusJours } from '../dates';
import { majuscule } from '../messages';
import type { Dossier, Evenement } from './types';

export const lundi = (jour: string) => plusJours(jour, -((new Date(jour + 'T12:00:00Z').getUTCDay() + 6) % 7));
export interface Rdv { e: Evenement; d: Dossier; jour: string }
/** Du lundi au vendredi. Le samedi et le dimanche n'apparaissent que s'ils portent un rendez-vous. */
export function semaine(debut: string, dossiers: Dossier[], evenements: Evenement[]): { jour: string; rdv: Rdv[] }[] {
  const par = new Map(dossiers.map((d) => [d.id, d])), fin = plusJours(debut, 6);
  const tous = evenements.filter((e) => e.type === 'rdv' && par.has(e.dossier_id)).map((e) => ({ e, d: par.get(e.dossier_id)!, jour: jourParis(e.quand) })).filter((x) => x.jour >= debut && x.jour <= fin).sort((a, b) => a.e.quand.localeCompare(b.e.quand));
  return Array.from({ length: 7 }, (_, i) => plusJours(debut, i)).map((jour) => ({ jour, rdv: tous.filter((x) => x.jour === jour) })).filter((x, i) => i < 5 || x.rdv.length);
}
/** Même heure de Paris, autre jour, y compris au changement d'heure. */
export function deplacer(quand: string, jour: string): string { const m = minutesParis(quand); return instantParis(jour, `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`); }
/** Jour voisin, sans s'arrêter le week-end. */
export function voisin(jour: string, pas: 1 | -1): string { let j = plusJours(jour, pas); while ([0, 6].includes(new Date(j + 'T12:00:00Z').getUTCDay())) j = plusJours(j, pas); return j; }

const joindre = (t: string) => (t ? ` Vous pouvez me joindre au ${t}.` : '');
export const messageReport = (d: Dossier, quand: string, moi: string, tel: string) => `Bonjour ${majuscule(d.prenom)}, votre rendez-vous change de date. Je vous attends le ${dateLongue(quand)} à ${heure(quand)}. Est-ce que cela vous convient ?${joindre(tel)} ${moi}, Emmaüs Connect`;
export const messageNouvelles = (d: Dossier, moi: string, tel: string) => `Bonjour ${majuscule(d.prenom)}, je prends de vos nouvelles. Comment avancent vos démarches ? Voulez-vous un rendez-vous ?${joindre(tel)} ${moi}, Emmaüs Connect`;

const instant = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, ''), propre = (t: string) => t.replace(/[\\;,]/g, (c) => '\\' + c).replace(/\s+/g, ' ');
/** Fichier agenda : le prénom seulement, sans nom, sans objet, sans téléphone. */
export function agendaIcs(l: Rdv[], maintenant: Date): string {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Triptik//Suivi//FR', 'CALSCALE:GREGORIAN',
    ...l.flatMap(({ e, d }) => ['BEGIN:VEVENT', `UID:${e.id}@triptik`, `DTSTAMP:${instant(maintenant)}`, `DTSTART:${instant(new Date(e.quand))}`, 'DURATION:PT1H', `SUMMARY:${propre(`Rendez-vous ${majuscule(d.prenom)}`).slice(0, 60)}`, 'CLASS:PRIVATE', 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n');
}

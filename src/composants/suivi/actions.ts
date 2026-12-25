'use client';
// Les gestes sur une démarche, communs à la journée et au dossier. Chacun peut être annulé.
import { dateChiffres, jourParis, plusJours } from '@/lib/dates';
import { demarche } from '@/lib/social/catalogue';
import { noterEnvoi } from '@/lib/social/demande';
import type { Demarche } from '@/lib/social/types';
import { useOutil } from '../outil';
import { useSuivi } from './etat';

const RELANCE = 15, REFUSEE = 'Refusée, réponse reçue', ligne = (x: Demarche, t: string) => `${x.note ? x.note.slice(0, 1900) + '\n' : ''}${t}`;
export const estRefusee = (x: Demarche) => x.etat === 'bloquee' && x.note.lastIndexOf(REFUSEE) > x.note.lastIndexOf('Envoyée le');
export function useGestes() {
  const o = useOutil(), s = useSuivi(), auj = jourParis(o.maintenant);
  const maj = (x: Demarche, c: Partial<Demarche>, dit: string, apres?: () => void) => s.modifier('suivi_demarches', x, c, dit, Object.fromEntries(Object.keys(c).map((k) => [k, x[k as keyof Demarche]])), apres);
  return {
    maj,
    cocher: (x: Demarche, k: string, dit?: string) => { const oui = !x.fait.includes(k); return maj(x, { fait: oui ? [...x.fait, k] : x.fait.filter((y) => y !== k) }, dit ?? (k[0] === 'p' ? (oui ? 'Papier reçu' : 'Papier marqué manquant') : oui ? 'Étape terminée' : 'Étape rouverte')); },
    deposer: (x: Demarche, apres?: () => void) => { const m = demarche(x.code), e = m?.reponse ? plusJours(auj, m.reponse.jours) : null; return maj(x, { etat: 'deposee', deposee_le: auj, echeance: e }, e ? `Déposée. Relance proposée le ${dateChiffres(e)}` : 'Déposée', apres); },
    /** Envoi confirmé par une personne, avec sa date, son moyen et le jour du rappel. */
    envoyer: (x: Demarche, e: { jour: string; moyen: string; ref: string; rappel: string | null }) => maj(x, { etat: 'deposee', deposee_le: e.jour, echeance: e.rappel, note: noterEnvoi(x.note, dateChiffres(e.jour), e.moyen, e.ref) }, e.rappel ? `Envoi noté. Rappel le ${dateChiffres(e.rappel)}` : 'Envoi noté'),
    accorder: (x: Demarche) => maj(x, { etat: 'finie', finie_le: auj, note: ligne(x, `Accordée, réponse reçue le ${dateChiffres(auj)}.`) }, 'Demande accordée'),
    /** Le motif du refus reste sur le papier : ici, seulement la date et la limite du recours. */
    refuser: (x: Demarche, limite: string | null) => maj(x, { etat: 'bloquee', echeance: limite, note: ligne(x, `${REFUSEE} le ${dateChiffres(auj)}.`) }, limite ? `Refus noté. Recours avant le ${dateChiffres(limite)}` : 'Refus noté'),
    completer: (x: Demarche) => maj(x, { etat: 'a_preparer', echeance: plusJours(auj, 7), note: ligne(x, `Papier demandé par l'administration le ${dateChiffres(auj)}.`) }, 'À compléter. Rappel dans 7 jours'),
    /** Une relance de l'administration n'est pas un échange avec la personne : elle est notée dans la démarche. */
    relancer: (x: Demarche, apres?: () => void) => { const e = plusJours(auj, RELANCE); return maj(x, { echeance: e, note: `${x.note ? x.note.slice(0, 1950) + '\n' : ''}Relancé le ${dateChiffres(auj)}.` }, `Relance notée. Prochain rappel le ${dateChiffres(e)}`, apres); },
    finir: (x: Demarche, apres?: () => void) => maj(x, { etat: 'finie', finie_le: auj }, 'Démarche terminée', apres),
    debloquer: (x: Demarche, apres?: () => void) => maj(x, { etat: x.deposee_le ? 'deposee' : 'a_preparer' }, 'Démarche débloquée', apres),
  };
}

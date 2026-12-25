'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { flushSync } from 'react-dom';
import { sb } from '@/lib/supabase';
import type { Infos } from '@/lib/social/cerfa';
import type { Demarche, Document, Dossier, Evenement, Groupe, Lien } from '@/lib/social/types';
import { useOutil } from '../outil';

type Table = 'suivi_groupes' | 'suivi_dossiers' | 'suivi_demarches' | 'suivi_evenements' | 'suivi_documents';
interface Donnees { groupes: Groupe[]; dossiers: Dossier[]; demarches: Demarche[]; evenements: Evenement[]; documents: Document[]; liens: Lien[] }
/** Cartes de la journée remises à plus tard et nombre de cartes faites : gardé en mémoire seulement, pour la journée. */
export interface Pile { jour: string; tard: string[]; faits: number }
type Ligne = { id: string; [colonne: string]: unknown };
interface Suivi extends Donnees {
  pret: boolean; panne: boolean; charger: () => Promise<void>; pile: Pile; setPile: Dispatch<SetStateAction<Pile>>;
  /** Date de naissance, adresse… saisies pour les formulaires. En mémoire seulement : rien n'est envoyé ni enregistré, tout disparaît à la fermeture de la page. */
  infos: Record<string, Infos>; setInfos: Dispatch<SetStateAction<Record<string, Infos>>>;
  /** « annuler » : ce que fait le bouton Annuler du message de confirmation. */
  creer: (t: Table, lignes: Ligne[], dit?: string, annulable?: boolean) => Promise<boolean>;
  /** « avant » : les valeurs à remettre si l'on annule. Refusé si quelqu'un d'autre a modifié la ligne entre-temps. */
  modifier: (t: Table, l: { id: string; version: number }, x: object, dit?: string, avant?: object, apres?: () => void) => Promise<boolean>;
  supprimer: (t: Table, id: string, dit?: string) => Promise<boolean>;
}
const Ctx = createContext<Suivi | null>(null);
export const useSuivi = () => useContext(Ctx)!;
/** Hors du suivi (Tarik, formateurs), il n'y a pas de dossiers : la barre de recherche s'en passe. */
export const useSuiviOuRien = () => useContext(Ctx);
const VIDE: Donnees = { groupes: [], dossiers: [], demarches: [], evenements: [], documents: [], liens: [] };
/** La carte suivante arrive en glissant, si le navigateur le permet et si la personne n'a pas réduit les animations. */
export function glisser(f: () => void) {
  if (!document.startViewTransition || !document.querySelector('.carte-focus') || matchMedia('(prefers-reduced-motion: reduce)').matches) return f();
  const v = document.startViewTransition(() => flushSync(f)); for (const p of [v.ready, v.finished, v.updateCallbackDone]) p.catch(() => {});
}
const REFUS: Record<string, string> = { '23514': 'Ce texte contient un élément interdit ici, par exemple un numéro de sécurité sociale.', '23505': 'Déjà enregistré.' };

const DOCUMENT = 'id, dossier_id, demarche_id, piece, titre, type, taille, recu_le, vu_le, valide, efface_le', LIEN = 'id, dossier_id, pieces, expire_le, coupe_le, cree_le', recents = (l: Document[]) => l.sort((a, b) => b.recu_le.localeCompare(a.recu_le));
async function tout<T>(t: Table | 'suivi_liens', colonnes = '*'): Promise<T[]> {
  const r: T[] = [];
  for (let i = 0; ; i += 1000) { const { data, error } = await sb.from(t).select(colonnes).order('id').range(i, i + 999); if (error) throw error; r.push(...(data as unknown as T[])); if (data.length < 1000) return r; }
}
export function FournisseurSuivi({ children }: { children: ReactNode }) {
  const o = useOutil(), [d, setD] = useState<Donnees | null>(null), [panne, setPanne] = useState(false), [pile, setPile] = useState<Pile>({ jour: '', tard: [], faits: 0 }), [infos, setInfos] = useState<Record<string, Infos>>({}), { dire } = o;
  const charger = useCallback(async () => {
    try {
      const [groupes, dossiers, demarches, evenements, documents, liens] = await Promise.all([tout<Groupe>('suivi_groupes'), tout<Dossier>('suivi_dossiers'), tout<Demarche>('suivi_demarches'), tout<Evenement>('suivi_evenements'), tout<Document>('suivi_documents', DOCUMENT), tout<Lien>('suivi_liens', LIEN)]);
      const n = { groupes: groupes.sort((a, b) => b.ordre - a.ordre), dossiers: dossiers.sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr')), demarches: demarches.sort((a, b) => a.cree_le.localeCompare(b.cree_le)), evenements: evenements.sort((a, b) => b.quand.localeCompare(a.quand)), documents: recents(documents), liens };
      glisser(() => setD(n)); setPanne(false);
    } catch { setPanne(true); }
  }, []);
  useEffect(() => { void charger(); const v = () => { if (document.visibilityState === 'visible') void charger(); }; document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v); }, [charger]);
  // Un papier peut arriver à tout moment : la liste se met à jour seule, chaque minute, tant que la page est visible.
  useEffect(() => { const i = setInterval(() => { if (document.visibilityState === 'visible') void tout<Document>('suivi_documents', DOCUMENT).then((l) => setD((x) => x && (l.length === x.documents.length && l.every((k) => x.documents.some((y) => y.id === k.id && y.valide === k.valide)) ? x : { ...x, documents: recents(l) }))).catch(() => {}); }, 60000); return () => clearInterval(i); }, []);
  const actions = useMemo(() => {
    const fin = async (error: { code?: string } | null, dit?: string, annuler?: () => void) => {
      if (error) dire(REFUS[error.code ?? ''] ?? "L'action n'a pas abouti. Vérifiez la connexion puis recommencez.", { erreur: true });
      await charger(); if (!error && dit) dire(dit, { annuler }); return !error;
    };
    const supprimer: Suivi['supprimer'] = async (t, id, dit = 'Supprimé') => fin((await sb.from(t).delete().eq('id', id)).error, dit);
    const modifier: Suivi['modifier'] = async (t, l, x, dit = 'Enregistré', avant, apres) => {
      const { data, error } = await sb.from(t).update(x).eq('id', l.id).eq('version', l.version).select('id');
      if (!error && !data.length) { dire('Cette fiche vient de changer. Elle est à jour maintenant : vérifiez puis recommencez.', { erreur: true }); await charger(); return false; }
      return fin(error, dit, avant && (() => void modifier(t, { id: l.id, version: l.version + 1 }, avant, 'Action annulée').then((ok) => ok && apres?.())));
    };
    const creer: Suivi['creer'] = async (t, l, dit = 'Enregistré', annulable) => fin((await sb.from(t).insert(l)).error, dit, annulable && l.length === 1 ? () => void supprimer(t, l[0].id, 'Action annulée') : undefined);
    return { creer, modifier, supprimer };
  }, [charger, dire]);
  return <Ctx.Provider value={{ ...(d ?? VIDE), pret: !!d, panne, charger, pile, setPile, infos, setInfos, ...actions }}>{children}</Ctx.Provider>;
}
/** Les pages du suivi attendent les dossiers. Le reste de l'outil, lui, n'attend pas. */
export function AttendreSuivi({ children }: { children: ReactNode }) {
  const s = useSuivi();
  if (s.pret) return children;
  return <main id="contenu" className="centre">{s.panne ? <><p>Impossible de charger le suivi.</p><button className="principal" onClick={() => void s.charger()}>Réessayer</button></> : <p role="status">Chargement…</p>}</main>;
}

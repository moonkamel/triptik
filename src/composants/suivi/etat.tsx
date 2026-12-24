'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { sb } from '@/lib/supabase';
import type { Demarche, Dossier, Evenement, Groupe } from '@/lib/social/types';
import { useOutil } from '../outil';

type Table = 'suivi_groupes' | 'suivi_dossiers' | 'suivi_demarches' | 'suivi_evenements';
interface Donnees { groupes: Groupe[]; dossiers: Dossier[]; demarches: Demarche[]; evenements: Evenement[] }
interface Suivi extends Donnees {
  creer: (t: Table, lignes: object[], dit?: string) => Promise<boolean>;
  modifier: (t: Table, l: { id: string; version: number }, x: object, dit?: string) => Promise<boolean>;
  supprimer: (t: Table, id: string, dit?: string) => Promise<boolean>;
}
const Ctx = createContext<Suivi | null>(null);
export const useSuivi = () => useContext(Ctx)!;
const REFUS: Record<string, string> = { '23514': 'Ce texte contient un élément interdit ici, par exemple un numéro de sécurité sociale.', '23505': 'Déjà enregistré.' };

async function tout<T>(t: Table): Promise<T[]> {
  const r: T[] = [];
  for (let i = 0; ; i += 1000) { const { data, error } = await sb.from(t).select('*').order('id').range(i, i + 999); if (error) throw error; r.push(...(data as T[])); if (data.length < 1000) return r; }
}
export function FournisseurSuivi({ children }: { children: ReactNode }) {
  const o = useOutil(), [d, setD] = useState<Donnees | null>(null), [panne, setPanne] = useState(false), { dire } = o;
  const charger = useCallback(async () => {
    try {
      const [groupes, dossiers, demarches, evenements] = await Promise.all([tout<Groupe>('suivi_groupes'), tout<Dossier>('suivi_dossiers'), tout<Demarche>('suivi_demarches'), tout<Evenement>('suivi_evenements')]);
      setD({ groupes: groupes.sort((a, b) => b.ordre - a.ordre), dossiers: dossiers.sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr')), demarches: demarches.sort((a, b) => a.cree_le.localeCompare(b.cree_le)), evenements: evenements.sort((a, b) => b.quand.localeCompare(a.quand)) }); setPanne(false);
    } catch { setPanne(true); }
  }, []);
  useEffect(() => { void charger(); const v = () => { if (document.visibilityState === 'visible') void charger(); }; document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v); }, [charger]);
  const actions = useMemo(() => {
    const fin = async (error: { code?: string } | null, dit?: string) => {
      if (error) dire(REFUS[error.code ?? ''] ?? "L'action n'a pas abouti. Vérifiez la connexion puis recommencez.", { erreur: true });
      await charger(); if (!error && dit) dire(dit); return !error;
    };
    return {
      creer: async (t: Table, l: object[], dit = 'Enregistré') => fin((await sb.from(t).insert(l)).error, dit),
      modifier: async (t: Table, l: { id: string; version: number }, x: object, dit = 'Enregistré') => {
        const { data, error } = await sb.from(t).update(x).eq('id', l.id).eq('version', l.version).select('id');
        if (!error && !data.length) { dire('Cette fiche vient de changer. Elle est à jour maintenant : vérifiez puis recommencez.', { erreur: true }); await charger(); return false; }
        return fin(error, dit);
      },
      supprimer: async (t: Table, id: string, dit = 'Supprimé') => fin((await sb.from(t).delete().eq('id', id)).error, dit),
    };
  }, [charger, dire]);
  if (!d) return <main id="contenu" className="centre">{panne ? <><p>Impossible de charger le suivi.</p><button className="principal" onClick={() => void charger()}>Réessayer</button></> : <p role="status">Chargement…</p>}</main>;
  return <Ctx.Provider value={{ ...d, ...actions }}>{children}</Ctx.Provider>;
}

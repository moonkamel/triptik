'use client';
// Rapport pour les financeurs : un texte sans nom, à relire, copier ou imprimer.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { dateChiffres, jourParis } from '@/lib/dates';
import { composerRapport, type ChiffresSuivi } from '@/lib/social/rapport';
import { sb } from '@/lib/supabase';
import type { Bilan } from '@/lib/types';
import { Boite, Copier } from './base';
import { texteErreur, useOutil } from './outil';

export function BoutonRapport({ recrutement, principal }: { recrutement: { nom: string; bilan: Bilan } | null; principal?: boolean }) {
  const o = useOutil(), [texte, setTexte] = useState<string | null>(null), [occupe, setOccupe] = useState(false);
  const ouvrir = async () => { setOccupe(true); const { data, error } = await sb.rpc('suivi_chiffres'); setOccupe(false); if (error) o.dire(texteErreur(error.message), { erreur: true }); else setTexte(composerRapport(data as ChiffresSuivi, recrutement, dateChiffres(jourParis(o.maintenant)))); };
  return <><button className={principal ? 'principal' : ''} disabled={occupe} onClick={() => void ouvrir()}>Rapport financeurs</button>
    {texte !== null && <Boite titre="Rapport pour les financeurs" fermer={() => setTexte(null)} large><p>Des nombres, aucun nom. Relisez et complétez avant de l&apos;envoyer.</p><label>Rapport<textarea rows={18} value={texte} onChange={(e) => setTexte(e.target.value)} /></label>
      <footer><Copier texte={texte}>Copier le texte</Copier><button className="principal" onClick={() => print()}>Imprimer ou enregistrer en PDF</button></footer>{createPortal(<article className="papier">{texte}</article>, document.body)}</Boite>}</>;
}

'use client';
import { useState } from 'react';
import { MOTIFS } from '@/lib/types';
import { majuscule } from '@/lib/messages';
import { instantParis, jourParis, plusOuvres } from '@/lib/dates';
import { Boite } from './base';
import { useOutil } from './outil';

/** « Choisir la suite » : l'outil propose, Justine décide. */
export function Sortie({ id, fermer }: { id: string; fermer: () => void }) {
  const o = useOutil(), c = o.candidats.get(id)!, e = o.etats.get(id);
  const propose = e?.action?.type === 'sortie' ? (e.raison.includes('NON') ? 'Candidat plus intéressé' : e.raison.includes('Ni le candidat') ? 'Injoignable' : '') : '';
  const [motif, setMotif] = useState(propose);
  const faire = async (a: string, p: object) => { if (await o.agir(id, a, p)) fermer(); };
  return (
    <Boite titre={`La suite pour ${majuscule(c.prenom)} ${majuscule(c.nom)}`} fermer={fermer}>
      {e?.raison && <p>{e.raison}.</p>}
      <fieldset><legend>Garder la candidature</legend>
        <div className="rangee">
          <button onClick={() => faire('rappel', { rappel_le: instantParis(plusOuvres(jourParis(o.maintenant), 1), '09:00') })}>Rappeler demain</button>
          <button onClick={() => faire('rappel', { rappel_le: instantParis(plusOuvres(jourParis(o.maintenant), 5), '09:00') })}>Rappeler dans une semaine</button>
        </div></fieldset>
      <fieldset><legend>Sortir de la session</legend>
        <label>Motif<select value={motif} onChange={(x) => setMotif(x.target.value)}><option value="">Choisir un motif</option>{MOTIFS.map((m) => <option key={m}>{m}</option>)}</select></label>
        <button className="principal" disabled={!motif} onClick={() => faire('etape', { etape: 'sorti', motif })}>{motif ? `Sortir : ${motif}` : 'Sortir'}</button>
      </fieldset>
    </Boite>
  );
}

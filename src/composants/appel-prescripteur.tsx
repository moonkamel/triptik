'use client';
import { useState } from 'react';
import { majuscule, nomPrescripteur } from '@/lib/messages';
import { afficherTelephone } from '@/lib/telephone';
import { Boite } from './base';
import { useOutil } from './outil';

export function AppelPrescripteur({ id, fermer }: { id: string; fermer: () => void }) {
  const o = useOutil(), c = o.candidats.get(id)!, p = o.prescripteurs.get(c.prescripteur_id ?? '');
  const [note, setNote] = useState('');
  const fin = async (resultat: string) => { if (await o.agir(id, 'appel_prescripteur', { resultat, note })) fermer(); };
  return (
    <Boite titre={`Appeler ${nomPrescripteur(p)}`} fermer={fermer}>
      <p>{p?.structure} · au sujet de <strong>{majuscule(c.prenom)} {majuscule(c.nom)}</strong></p>
      {p?.telephone ? <a className="numero" href={`tel:${p.telephone}`}>{afficherTelephone(p.telephone)}</a> : <p>Aucun numéro connu.</p>}
      <label>Note<textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <p className="aide">Pas d&apos;information de santé ni de titre de séjour ici.</p>
      <footer><button onClick={() => fin('ne_repond_pas')}>Ne répond pas</button><button className="principal" onClick={() => fin('a_repondu')}>A répondu</button></footer>
    </Boite>
  );
}

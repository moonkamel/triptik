'use client';
// Feuille de route : une page en français simple, à remettre à la personne. Ni note, ni objet de rendez-vous, ni nom de famille.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { dateLongue, heure } from '@/lib/dates';
import { majuscule } from '@/lib/messages';
import { etatDemarche, ouvertes, prochainRdv, type Etat } from '@/lib/social/parcours';
import type { Dossier } from '@/lib/social/types';
import { Boite, Vide } from '../base';
import { useOutil } from '../outil';
import { useSuivi } from './etat';
import { useSignature } from './prevenir';

export function FeuilleDeRoute({ d, fermer }: { d: Dossier; fermer: () => void }) {
  const o = useOutil(), s = useSuivi(), [moi, tel] = useSignature(), l = ouvertes(s.demarches.filter((x) => x.dossier_id === d.id)), [choix, setChoix] = useState(() => l.slice(0, 4).map((e) => e.x.id));
  const rdv = prochainRdv(s.evenements.filter((e) => e.dossier_id === d.id), o.maintenant), pris = l.filter((e) => choix.includes(e.x.id)).map((e) => etatDemarche(e.x));
  const page = <><h1>Ma feuille de route</h1><p>Bonjour {majuscule(d.prenom)}. Voici où en sont vos démarches, au {dateLongue(o.maintenant.toISOString())}.</p>
    {rdv && <section className="route-rdv"><h2>Notre prochain rendez-vous</h2><p><strong>{dateLongue(rdv.quand)} à {heure(rdv.quand)}</strong></p></section>}
    {pris.map((e: Etat) => { const m = e.papiers.filter((p) => !p.fait), suite = e.etapes.filter((p) => !p.fait); return <section key={e.x.id}><h2>{e.x.titre}</h2>
      {e.x.etat === 'deposee' && <p>La demande est déposée. Nous attendons la réponse.</p>}
      {suite[0] && <p><strong>Maintenant :</strong> {suite[0].texte}</p>}{suite[1] && <p><strong>Ensuite :</strong> {suite[1].texte}</p>}{!suite.length && e.x.etat !== 'deposee' && <p>Toutes les étapes sont faites.</p>}
      {m.length > 0 && e.x.etat !== 'deposee' && <><p><strong>Papiers à apporter :</strong></p><ul>{m.map((p) => <li key={p.cle}>{p.texte}</li>)}</ul></>}</section>; })}
    <p className="route-pied">Une question ? Demandez {moi}{tel && ` au ${tel}`}, Emmaüs Connect.</p></>;
  return <Boite titre="Feuille de route" fermer={fermer} large>{l.length ? <fieldset className="rangee"><legend>Démarches à montrer</legend>{l.map((e) => <label key={e.x.id} className="case"><input type="checkbox" checked={choix.includes(e.x.id)} onChange={() => setChoix(choix.includes(e.x.id) ? choix.filter((k) => k !== e.x.id) : [...choix, e.x.id])} />{e.x.titre}</label>)}</fieldset> : <Vide>Aucune démarche ouverte à montrer.</Vide>}
    <div className="route">{page}</div><footer><span className="aide">Vos notes n&apos;y figurent pas.</span><button className="principal" disabled={!pris.length && !rdv} onClick={() => print()}>Imprimer ou enregistrer en PDF</button></footer>
    {createPortal(<article className="papier papier-route">{page}</article>, document.body)}</Boite>;
}

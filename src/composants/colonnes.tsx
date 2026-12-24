'use client';
// Recrutement en colonnes : où en est chacun, et un seul geste par personne. L'ordre suit les échéances, jamais une note.
import Link from 'next/link';
import { useState } from 'react';
import { dateCourte } from '@/lib/dates';
import { majuscule } from '@/lib/messages';
import type { Etat } from '@/lib/relance';
import { LIBELLE_DECISION, type Candidat } from '@/lib/types';
import { Icone } from './base';
import { useOutil } from './outil';

const VOIES = [['contacter', 'À contacter'], ['attente', 'En contact'], ['convoques', 'Convoqués'], ['confirmes', 'Confirmés'], ['evalues', 'Évalués'], ['integres', 'Intégrés']] as const;
type Voie = (typeof VOIES)[number][0];
const LIMITE = 12;
export function Colonnes({ liste, suite, agirSur }: { liste: Candidat[]; suite: Candidat[]; agirSur: (c: Candidat, e: Etat) => void }) {
  const o = useOutil(), [tout, setTout] = useState<Voie | null>(null), par = new Map<Voie, Candidat[]>(VOIES.map(([k]) => [k, []]));
  for (const c of liste) par.get(c.etape === 'convoque' ? 'convoques' : c.etape === 'convocation_confirmee' ? 'confirmes' : o.etats.get(c.id)!.compteur === 'a_contacter' ? 'contacter' : 'attente')!.push(c);
  for (const c of suite) par.get(c.etape === 'integre' ? 'integres' : 'evalues')!.push(c);
  return <div className="voies" role="region" aria-label="Candidats par étape" tabIndex={0}>{VOIES.map(([k, nom]) => { const l = par.get(k)!; return <section key={k} className="voie" aria-label={nom}><h2>{nom}<span>{l.length}</span></h2>
    <ul>{(tout === k ? l : l.slice(0, LIMITE)).map((c) => { const e = o.etats.get(c.id)!, an = o.annonces.get(c.id), ev = o.evaluations.get(c.id), qui = `${majuscule(c.prenom)} ${majuscule(c.nom)}`, cr = o.creneaux.find((x) => x.id === c.creneau_id), present = o.presents.get(c.id);
      return <li key={c.id} className={`cand${e.du && e.retard > 0 ? ' retard' : ''}`}><button className="lien nom-cand" onClick={() => o.ouvrirFiche(c.id)}><strong>{qui}</strong></button>
        <p>{present ? <em>{present} est sur cette fiche</em> : e.compteur ? <>{e.raison}{e.retard > 0 ? `, ${e.retard} jour${e.retard > 1 ? 's' : ''} de retard` : cr && (k === 'convoques' || k === 'confirmes') ? `, le ${dateCourte(cr.debut)}` : ''}</> : ev?.decision ? LIBELLE_DECISION[ev.decision] : 'En attente du comité'}</p>
        {e.action ? <button className={e.du ? 'geste du' : 'geste'} onClick={() => agirSur(c, e)}><Icone nom={e.action.type === 'sortie' || e.action.type === 'presence' ? 'personne' : e.action.canal} />{e.action.libelle}</button>
          : an && (an.candidat === 'a_envoyer' || an.candidat === 'a_relancer' || an.rentree === 'a_envoyer') ? <Link className="bouton geste du" href="/resultats">{an.candidat === 'a_envoyer' ? 'Annoncer le résultat' : an.candidat === 'a_relancer' ? 'Relancer' : 'Envoyer la rentrée'}</Link>
          : !e.compteur && !ev?.decision ? <Link className="bouton geste" href="/comite">Voir au comité</Link> : null}</li>; })}</ul>
    {!l.length && <p className="jour-vide">Personne</p>}{tout !== k && l.length > LIMITE && <button className="discret" onClick={() => setTout(k)}>Voir les {l.length - LIMITE} autres</button>}</section>; })}</div>;
}

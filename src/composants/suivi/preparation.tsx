'use client';
// Rendez-vous préparé : tout ce qu'il faut avoir sous les yeux, sur un seul écran.
import { useState } from 'react';
import { dateLongue, heure, ilYa } from '@/lib/dates';
import { demarche } from '@/lib/social/catalogue';
import { dernierEchange, ouvertes } from '@/lib/social/parcours';
import { TYPES_EVENEMENT, type Dossier, type Evenement } from '@/lib/social/types';
import { ouvrirBarre } from '../barre';
import { Boite, Icone, Vide } from '../base';
import { useOutil } from '../outil';
import { useGestes } from './actions';
import { LienDossier, LigneCerfa, nomDe } from './elements';
import { useSuivi } from './etat';
import { FeuilleDeRoute } from './feuille';

export function Preparation({ d, e, fermer }: { d: Dossier; e?: Evenement; fermer: () => void }) {
  const o = useOutil(), s = useSuivi(), g = useGestes(), [feuille, setFeuille] = useState(false), [occupe, setOccupe] = useState(false), evts = s.evenements.filter((x) => x.dossier_id === d.id), dernier = dernierEchange(evts), l = ouvertes(s.demarches.filter((x) => x.dossier_id === d.id));
  const cerfa = [...new Set(l.filter((x) => x.x.etat !== 'deposee').flatMap((x) => demarche(x.x.code)?.cerfa ?? []))], fait = async (f: () => Promise<boolean>) => { setOccupe(true); await f(); setOccupe(false); };
  if (feuille) return <FeuilleDeRoute d={d} fermer={() => setFeuille(false)} />;
  return <Boite titre={`Préparer : ${nomDe(d)}`} fermer={fermer} large><div className="preparation">
    {e && <p className="prep-quand"><Icone nom="calendrier" taille={20} /> <strong>{dateLongue(e.quand)} à {heure(e.quand)}</strong>{e.texte && ` · ${e.texte}`}</p>}
    <section><h3>La dernière fois</h3>{dernier ? <p>{TYPES_EVENEMENT[dernier.type]}, {ilYa(dernier.quand, o.maintenant)}.{dernier.texte && ` ${dernier.texte}`}</p> : <p>Premier échange.</p>}{d.objectifs.some((x) => !x.fait) && <p>Objectif : {d.objectifs.filter((x) => !x.fait).map((x) => x.texte).join(', ')}</p>}</section>
    <section><h3>À faire ensemble</h3>{l.length ? <ul className="prep-demarches">{l.map(({ x, suivante, papiers }) => { const m = papiers.filter((p) => !p.fait); return <li key={x.id}><strong>{x.titre}{x.etat === 'bloquee' && ' (bloquée)'}</strong>
      <p>{x.etat === 'deposee' ? 'Déposée, réponse attendue.' : suivante ? `Étape suivante : ${suivante.texte}` : 'Toutes les étapes sont faites.'}</p>
      {m.length > 0 && x.etat !== 'deposee' && <div className="papiers" role="group" aria-label={`Papiers manquants, ${x.titre}`}><span>Papiers manquants, cliquez quand ils arrivent :</span>{m.map((p) => <button key={p.cle} disabled={occupe} onClick={() => void fait(() => g.cocher(x, p.cle))}>{p.texte}</button>)}</div>}</li>; })}</ul> : <Vide>Aucune démarche ouverte.</Vide>}</section>
    {cerfa.length > 0 && <section><h3>Formulaires</h3><ul className="docs">{cerfa.map((n) => <LigneCerfa key={n} n={n} dossier={d} />)}</ul></section>}
  </div><footer><LienDossier d={d}>Ouvrir le dossier</LienDossier><button onClick={() => setFeuille(true)}><Icone nom="document" /> Feuille de route</button><button className="principal" onClick={() => { fermer(); setTimeout(() => ouvrirBarre(`entretien ${nomDe(d)}, `)); }}>Noter l&apos;entretien</button></footer></Boite>;
}

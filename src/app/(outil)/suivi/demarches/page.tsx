'use client';
import { useState } from 'react';
import { Boite, Icone, Vide } from '@/composants/base';
import { Guide } from '@/composants/suivi/elements';
import { DEMARCHES, THEMES, type Modele, type Theme } from '@/lib/social/catalogue';

const simple = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export default function Demarches() {
  const [q, setQ] = useState(''), [ouvert, setOuvert] = useState<Modele | null>(null), l = DEMARCHES.filter((d) => simple(`${d.titre} ${d.pour} ${THEMES[d.theme]}`).includes(simple(q)));
  return <main id="contenu" className="suivi"><div className="titre"><h1>Guides des démarches</h1><label className="recherche"><Icone nom="loupe" /><input type="search" placeholder="RSA, logement, permis…" aria-label="Chercher une démarche" value={q} onChange={(e) => setQ(e.target.value)} /></label></div>
    {(Object.keys(THEMES) as Theme[]).map((t) => { const x = l.filter((d) => d.theme === t); return x.length ? <section key={t} className="theme"><h2>{THEMES[t]}</h2><ul className="cartes-demarches">{x.map((d) => <li key={d.code}><button onClick={() => setOuvert(d)}><strong>{d.titre}</strong><span>{d.pour}</span></button></li>)}</ul></section> : null; })}
    {!l.length && <Vide>Aucune démarche trouvée.</Vide>}{ouvert && <Boite titre={ouvert.titre} fermer={() => setOuvert(null)} large><Guide m={ouvert} /></Boite>}</main>;
}

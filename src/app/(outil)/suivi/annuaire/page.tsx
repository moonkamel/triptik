'use client';
import { useState } from 'react';
import { CarteContact, Externe } from '@/composants/suivi/elements';
import { AIDANTS_CONNECT, CONTACTS, PORTAILS, THEMES, VERIFIE_LE, type Portail, type Theme } from '@/lib/social/catalogue';
import { dateChiffres } from '@/lib/dates';
export default function Annuaire() {
  const [t, setT] = useState<Theme | ''>('');
  return <main id="contenu" className="suivi"><div className="titre"><h1>Portails et contacts</h1></div>
    <section className="bloc"><h2>Se connecter pour une personne</h2><p>Avec Aidants Connect, la personne signe un mandat et vous agissez en son nom sur les sites reliés à FranceConnect. Il faut que l&apos;association soit habilitée. Ne notez jamais le mot de passe d&apos;une personne.</p><Externe href={AIDANTS_CONNECT} className="bouton principal">Ouvrir Aidants Connect</Externe></section>
    <h2>Portails officiels</h2><ul className="portails">{(Object.entries(PORTAILS) as [string, Portail][]).map(([k, p]) => <li key={k}><Externe href={p.url}><strong>{p.nom}</strong>{p.aide && <span>{p.aide}</span>}</Externe></li>)}</ul>
    <h2>Autour de Roubaix</h2><div className="filtres"><div className="segments" role="group" aria-label="Thème"><button aria-pressed={!t} onClick={() => setT('')}>Tous</button>{Object.entries(THEMES).map(([k, n]) => <button key={k} aria-pressed={t === k} onClick={() => setT(k as Theme)}>{n}</button>)}</div></div>
    <ul className="contacts-suivi">{Object.entries(CONTACTS).filter(([, c]) => !t || c.themes.includes(t)).map(([k, c]) => <CarteContact key={k} c={c} />)}</ul><p className="aide">Source : annuaire de service-public.gouv.fr, vérifié le {dateChiffres(VERIFIE_LE)}.</p></main>;
}

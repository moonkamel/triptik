'use client';
import { useEffect, useMemo, useState } from 'react';
import { Etiquette, Icone, Vide } from '@/composants/base';
import { useOutil } from '@/composants/outil';
import { Ajouter } from '@/composants/suivi/ajouter';
import { LienDossier, Pastille } from '@/composants/suivi/elements';
import { useSuivi } from '@/composants/suivi/etat';
import { ilYa } from '@/lib/dates';
import { DEMARCHES, demarche, THEMES, type Theme } from '@/lib/social/catalogue';
import { taches } from '@/lib/social/journee';
import { ouverte } from '@/lib/social/types';
import { afficherTelephone } from '@/lib/telephone';

const simple = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export default function Personnes() {
  const o = useOutil(), s = useSuivi(), [ordre, setOrdre] = useState<number | null>(null), [q, setQ] = useState(''), [theme, setTheme] = useState<Theme | ''>(''), [clos, setClos] = useState(false), [ajout, setAjout] = useState(false);
  useEffect(() => { const lire = () => setOrdre(Number(location.hash.slice(1)) || null); lire(); addEventListener('hashchange', lire); return () => removeEventListener('hashchange', lire); }, []);
  const g = s.groupes.find((x) => x.ordre === ordre) ?? null, t = useMemo(() => taches(s.dossiers, s.demarches, s.evenements, o.maintenant, s.documents), [s, o.maintenant]);
  const codes = new Set(DEMARCHES.filter((d) => d.theme === theme).map((d) => d.code));
  const l = s.dossiers.filter((d) => (!g || d.groupe_id === g.id) && (d.statut === 'clos') === clos && (!q || simple(`${d.prenom} ${d.nom} ${d.prenom}`).includes(simple(q))) && (!theme || s.demarches.some((x) => x.dossier_id === d.id && ouverte(x) && codes.has(x.code))));
  const choisir = (n: number | null) => { history.replaceState(null, '', n ? `#${n}` : location.pathname); setOrdre(n); };
  return <main id="contenu" className="suivi"><div className="titre"><h1>Personnes suivies</h1><button className="principal" onClick={() => setAjout(true)}><Icone nom="personne" /> Ouvrir un dossier</button></div>
    <div className="filtres"><div className="segments" role="group" aria-label="Session"><button aria-pressed={!g} onClick={() => choisir(null)}>Toutes</button>{s.groupes.map((x) => <button key={x.id} aria-pressed={g?.id === x.id} onClick={() => choisir(x.ordre)}>{x.nom}</button>)}</div>
      <label className="recherche"><Icone nom="loupe" /><input type="search" placeholder="Chercher une personne" aria-label="Chercher une personne" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <select aria-label="Thème des démarches ouvertes" value={theme} onChange={(e) => setTheme(e.target.value as Theme | '')}><option value="">Toutes les démarches</option>{Object.entries(THEMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      <button aria-pressed={clos} onClick={() => setClos(!clos)}>Dossiers clos</button></div>
    {l.length ? <ul className="personnes">{l.map((d) => { const x = s.demarches.filter((k) => k.dossier_id === d.id && ouverte(k)), a = t.filter((k) => k.dossier.id === d.id), pire = a[0];
      return <li key={d.id}><Pastille d={d} /><div className="qui"><LienDossier d={d} /><span>{s.groupes.find((k) => k.id === d.groupe_id)?.nom}{d.telephone && ` · ${afficherTelephone(d.telephone)}`}</span></div>
        <div className="ses-demarches">{x.slice(0, 3).map((k) => <Etiquette key={k.id} ton={k.etat === 'bloquee' ? 'orange' : k.etat === 'deposee' ? 'bleu' : 'gris'}>{demarche(k.code)?.titre ?? k.titre}</Etiquette>)}{x.length > 3 && <span>+ {x.length - 3}</span>}{!x.length && <span>Aucune démarche ouverte</span>}</div>
        <div className="son-etat">{pire ? <Etiquette ton={pire.ton} icone={pire.ton === 'rouge' ? 'alerte' : 'attente'}>{a.length > 1 ? `${a.length} actions` : pire.ton === 'rouge' ? 'En retard' : pire.ton === 'bleu' ? "Aujourd'hui" : 'À faire'}</Etiquette> : <Etiquette ton="vert" icone="ok">À jour</Etiquette>}<span>Contact {ilYa(d.dernier_contact, o.maintenant)}</span></div></li>; })}</ul>
      : <Vide>{s.dossiers.length ? 'Personne ne correspond à ces filtres.' : "Aucun dossier. Ouvrez le premier avec le bouton « Ouvrir un dossier »."}</Vide>}
    {ajout && <Ajouter groupe={g ?? s.groupes[0]} fermer={() => setAjout(false)} />}
  </main>;
}

'use client';
import { useEffect, useState } from 'react';
import { demarche } from '@/lib/social/catalogue';
import { sb } from '@/lib/supabase';
interface Bilan { groupes: { nom: string; actifs: number; clos: number }[]; demarches: { en_cours: number; finies: number }; par_demarche: { code: string; dossiers: number | null }[] }
export function Chiffres() {
  const [b, setB] = useState<Bilan | null>(null), [panne, setPanne] = useState(false);
  useEffect(() => { void sb.rpc('suivi_chiffres').then(({ data, error }) => (error ? setPanne(true) : setB(data as Bilan))); }, []);
  return <main id="contenu" className="suivi"><div className="titre"><h1>Suivi social en chiffres</h1></div><p className="confidentiel">Les dossiers sont confidentiels : seule la personne chargée du suivi peut les lire. Vous voyez des nombres, sans nom.</p>
    {panne && <p role="alert">Impossible de charger les chiffres.</p>}
    {b && <><ul className="sessions-suivi">{b.groupes.map((g) => <li key={g.nom} className="carte-session"><h2>{g.nom}</h2><p className="gros">{g.actifs}</p><p>suivi{g.actifs > 1 ? 's' : ''} en cours, {g.clos} clos</p></li>)}</ul>
      <div className="deux-colonnes"><section className="bloc"><h2>Démarches</h2><p><strong>{b.demarches.en_cours}</strong> en cours, <strong>{b.demarches.finies}</strong> terminée{b.demarches.finies > 1 ? 's' : ''}</p></section>
        <section className="bloc"><h2>Personnes par démarche</h2>{b.par_demarche.length ? <table><tbody>{b.par_demarche.map((x) => <tr key={x.code}><td>{demarche(x.code)?.titre ?? 'Autre démarche'}</td><td>{x.dossiers ?? 'moins de 5'}</td></tr>)}</tbody></table> : <p>Aucune démarche.</p>}</section></div></>}
  </main>;
}

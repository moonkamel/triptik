'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Icone, Vide } from '@/composants/base';
import { useOutil } from '@/composants/outil';
import { Ajouter } from '@/composants/suivi/ajouter';
import { CarteFocus } from '@/composants/suivi/carte';
import { LienDossier, nomDe, Pastille, versDossier } from '@/composants/suivi/elements';
import { useSuivi } from '@/composants/suivi/etat';
import { dateCourte, dateLongue, jourParis } from '@/lib/dates';
import { aVenir, taches } from '@/lib/social/journee';
import { ouverte, type Groupe } from '@/lib/social/types';

export default function Journee() {
  const o = useOutil(), s = useSuivi(), auj = jourParis(o.maintenant), [ajout, setAjout] = useState<Groupe | null>(null), [voir, setVoir] = useState(false);
  const t = useMemo(() => taches(s.dossiers, s.demarches, s.evenements, o.maintenant, s.documents), [s, o.maintenant]), v = useMemo(() => aVenir(s.dossiers, s.demarches, s.evenements, o.maintenant), [s, o.maintenant]);
  const actifs = s.dossiers.filter((d) => d.statut === 'actif'), ids = new Set(actifs.map((d) => d.id)), rdv = t.filter((x) => x.ton === 'bleu').length, groupes = s.groupes.slice(0, 3);
  const chiffres: [number, string][] = [[actifs.length, `suivi${actifs.length > 1 ? 's' : ''} en cours`], [t.length, 'à faire'], [rdv, "rendez-vous aujourd'hui"], [s.demarches.filter((x) => ouverte(x) && ids.has(x.dossier_id)).length, 'démarches ouvertes']];
  const nouvelle = () => { const n = Math.max(...s.groupes.map((g) => g.ordre)) + 1; void s.creer('suivi_groupes', [{ id: crypto.randomUUID(), nom: `Session ${n}`, ordre: n, session_id: s.groupes.some((g) => g.session_id === o.session.id) ? null : o.session.id }], `Session ${n} ajoutée`); };
  return <main id="contenu" className="suivi journee">
    <div className="titre"><div><h1>Bonjour {o.moi.prenom}</h1><p className="date-jour">{dateLongue(auj)}. {t.length ? `${t.length} action${t.length > 1 ? 's' : ''} vous attend${t.length > 1 ? 'ent' : ''}.` : 'Tout est à jour.'}</p></div>
      <dl className="reperes">{chiffres.map(([n, l]) => <div key={l}><dd>{n}</dd><dt>{l}</dt></div>)}</dl></div>
    <div className="colonnes-journee"><CarteFocus t={t} />
      <section className="suite-jours"><h2>Les 14 prochains jours</h2>{v.length ? <ul className="agenda">{v.slice(0, voir ? 99 : 6).map((k) => <li key={k.cle}><time dateTime={k.jour}>{dateCourte(k.jour)}</time><div><strong>{k.titre}</strong><span><LienDossier d={k.dossier} />{k.detail && ` · ${k.detail}`}</span></div></li>)}</ul> : <Vide>Rien de prévu.</Vide>}{!voir && v.length > 6 && <button onClick={() => setVoir(true)}>Voir les {v.length - 6} suivants</button>}</section></div>
    {t.length > 1 && <details className="toute-liste"><summary>Voir toute la liste ({t.length})</summary><ul className="taches">{t.map((k) => <li key={k.cle} className={k.ton}><Pastille d={k.dossier} /><div><strong>{k.titre}</strong><span><LienDossier d={k.dossier} /> · {k.detail}</span></div><Icone nom={k.ton === 'bleu' ? 'calendrier' : 'attente'} taille={20} /></li>)}</ul></details>}
    <h2>Vos sessions</h2>
    <ul className="sessions-suivi">{groupes.map((g) => { const ds = s.dossiers.filter((d) => d.groupe_id === g.id), a = ds.filter((d) => d.statut === 'actif'), x = new Set(ds.map((d) => d.id)), dem = s.demarches.filter((k) => x.has(k.dossier_id) && k.etat !== 'abandonnee'), f = dem.filter((k) => k.etat === 'finie').length;
      return <li key={g.id} className="carte-session"><div><h3><Link href={`/suivi/personnes#${g.ordre}`}>{g.nom}</Link></h3><p>{a.length} personne{a.length > 1 ? 's' : ''}{dem.length > 0 && `, ${f} démarche${f > 1 ? 's' : ''} terminée${f > 1 ? 's' : ''} sur ${dem.length}`}</p>{dem.length > 0 && <progress max={dem.length} value={f} aria-label={`${g.nom} : démarches terminées`} />}</div>
        <div className="gens">{a.map((d) => { const n = t.filter((k) => k.dossier.id === d.id).length; return <Link key={d.id} href={versDossier(d.id)} title={nomDe(d)} className={n ? 'attend' : ''} aria-label={n ? `${nomDe(d)}, ${n} à faire` : nomDe(d)}><Pastille d={d} /></Link>; })}<button onClick={() => setAjout(g)}>Ajouter</button></div></li>; })}
    </ul>
    <p className="rangee fin-sessions">{s.groupes.length > 3 && <Link href="/suivi/personnes">Sessions plus anciennes</Link>}<button className="discret" onClick={nouvelle}>Créer la session suivante</button></p>
    {ajout && <Ajouter groupe={ajout} fermer={() => setAjout(null)} />}
  </main>;
}

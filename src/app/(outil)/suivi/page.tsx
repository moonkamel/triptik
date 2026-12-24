'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Etiquette, Icone, Vide } from '@/composants/base';
import { useOutil } from '@/composants/outil';
import { Ajouter } from '@/composants/suivi/ajouter';
import { LienDossier, Pastille } from '@/composants/suivi/elements';
import { useSuivi } from '@/composants/suivi/etat';
import { dateCourte, dateLongue, jourParis } from '@/lib/dates';
import { aVenir, taches } from '@/lib/social/journee';
import { ouverte, type Groupe } from '@/lib/social/types';

export default function Journee() {
  const o = useOutil(), s = useSuivi(), auj = jourParis(o.maintenant), [ajout, setAjout] = useState<Groupe | null>(null), [tous, setTous] = useState(false);
  const t = useMemo(() => taches(s.dossiers, s.demarches, s.evenements, o.maintenant), [s, o.maintenant]), v = useMemo(() => aVenir(s.dossiers, s.demarches, s.evenements, o.maintenant), [s, o.maintenant]);
  const actifs = s.dossiers.filter((d) => d.statut === 'actif'), ids = new Set(actifs.map((d) => d.id)), rdv = t.filter((x) => x.ton === 'bleu').length, groupes = s.groupes.slice(0, 3);
  const chiffres: [number, string][] = [[actifs.length, `suivi${actifs.length > 1 ? 's' : ''} en cours`], [t.length, 'à faire'], [rdv, "rendez-vous aujourd'hui"], [s.demarches.filter((x) => ouverte(x) && ids.has(x.dossier_id)).length, 'démarches ouvertes']];
  const nouvelle = () => { const n = Math.max(...s.groupes.map((g) => g.ordre)) + 1; void s.creer('suivi_groupes', [{ id: crypto.randomUUID(), nom: `Session ${n}`, ordre: n, session_id: s.groupes.some((g) => g.session_id === o.session.id) ? null : o.session.id }], `Session ${n} ajoutée`); };
  return <main id="contenu" className="suivi">
    <section className="accueil"><div><h1>Bonjour {o.moi.prenom}</h1><p>{dateLongue(auj)}. {t.length ? `${t.length} action${t.length > 1 ? 's' : ''} vous attend${t.length > 1 ? 'ent' : ''}.` : 'Tout est à jour.'}</p></div><dl>{chiffres.map(([n, l]) => <div key={l}><dd>{n}</dd><dt>{l}</dt></div>)}</dl></section>
    <h2 className="invisible">Sessions</h2>
    <ul className="sessions-suivi">{groupes.map((g) => { const ds = s.dossiers.filter((d) => d.groupe_id === g.id), a = ds.filter((d) => d.statut === 'actif'), x = new Set(ds.map((d) => d.id)), dem = s.demarches.filter((k) => x.has(k.dossier_id) && k.etat !== 'abandonnee'), f = dem.filter((k) => k.etat === 'finie').length, u = t.filter((k) => x.has(k.dossier.id) && k.ton !== 'bleu').length;
      return <li key={g.id} className="carte-session"><h3><Link href={`/suivi/personnes#${g.ordre}`}>{g.nom}</Link></h3><p className="gros">{a.length}<small> personne{a.length > 1 ? 's' : ''} suivie{a.length > 1 ? 's' : ''}</small></p>
        {dem.length ? <><progress max={dem.length} value={f} aria-label={`${g.nom} : démarches terminées`} /><p>{f} démarche{f > 1 ? 's' : ''} terminée{f > 1 ? 's' : ''} sur {dem.length}</p></> : <p>Aucune démarche</p>}
        <p className="rangee">{u > 0 && <Etiquette ton="orange" icone="attente">{u} à faire</Etiquette>}<button onClick={() => setAjout(g)}>Ajouter</button></p></li>; })}
    </ul>
    <p className="rangee fin-sessions">{s.groupes.length > 3 && <Link href="/suivi/personnes">Sessions plus anciennes</Link>}<button className="discret" onClick={nouvelle}>Créer la session suivante</button></p>
    <div className="colonnes-journee">
      <section className="bloc"><h2>À faire</h2>{t.length ? <ul className="taches">{(tous ? t : t.slice(0, 12)).map((k) => <li key={k.cle} className={k.ton}><Pastille d={k.dossier} /><div><strong>{k.titre}</strong><span><LienDossier d={k.dossier} /> · {k.detail}</span></div>
        {k.evenement && k.ton === 'orange' ? <button onClick={() => void s.modifier('suivi_evenements', k.evenement!, { fait: true }, 'Rendez-vous confirmé')}>Oui, il a eu lieu</button> : <Icone nom={k.ton === 'bleu' ? 'calendrier' : 'attente'} taille={20} />}</li>)}</ul> : <Vide>Rien d&apos;urgent. Bonne journée !</Vide>}
        {!tous && t.length > 12 && <button onClick={() => setTous(true)}>Voir les {t.length - 12} autres</button>}</section>
      <section className="bloc"><h2>Les 14 prochains jours</h2>{v.length ? <ul className="agenda">{v.map((k) => <li key={k.cle}><time dateTime={k.jour}>{dateCourte(k.jour)}</time><div><strong>{k.titre}</strong><span><LienDossier d={k.dossier} />{k.detail && ` · ${k.detail}`}</span></div></li>)}</ul> : <Vide>Rien de prévu.</Vide>}</section>
    </div>
    {ajout && <Ajouter groupe={ajout} fermer={() => setAjout(null)} />}
  </main>;
}

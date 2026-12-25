'use client';
// Toutes les demandes de toutes les personnes, rangées par ce qu'il reste à faire.
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Boite, Icone, Vide } from '@/composants/base';
import { useOutil } from '@/composants/outil';
import { NouvelleDemarche } from '@/composants/suivi/demarche';
import { nomDe, versDemande } from '@/composants/suivi/elements';
import { useSuivi } from '@/composants/suivi/etat';
import { dateChiffres, jourParis, plusJours } from '@/lib/dates';
import { demarche, THEMES, type Theme } from '@/lib/social/catalogue';
import { demandes, PHASES, type Ligne, type Phase } from '@/lib/social/demande';

const simple = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), MAX = 25;
const VIDES: Record<Phase, string> = { preparer: 'Rien à préparer.', prete: 'Une demande arrive ici quand tous ses papiers sont cochés.', envoyee: 'Aucune réponse attendue.', bloquee: 'Rien de bloqué.' };
function detail(l: Ligne): string {
  const e = l.x.echeance && dateChiffres(l.x.echeance);
  if (l.phase === 'preparer') return `${l.manque.length} papier${l.manque.length > 1 ? 's' : ''} à réunir${e ? `, pour le ${e}` : ''}`;
  if (l.phase === 'prete') return e ? `À envoyer avant le ${e}` : 'Tous les papiers sont là';
  if (l.phase === 'envoyee') return `${l.x.deposee_le ? `Envoyée le ${dateChiffres(l.x.deposee_le)}` : 'Envoyée'}${e ? `, rappel le ${e}` : ''}`;
  return e ? `À régler avant le ${e}` : l.x.note.split('\n').at(-1)?.slice(0, 80) || 'Raison à noter';
}
const geste = (l: Ligne) => (l.phase === 'preparer' ? 'Préparer' : l.phase === 'prete' ? 'Envoyer' : l.phase === 'envoyee' ? (l.retard ? 'Relancer' : 'Suivre') : 'Débloquer');
export default function Demandes() {
  const o = useOutil(), s = useSuivi(), auj = jourParis(o.maintenant), [q, setQ] = useState(''), [theme, setTheme] = useState<Theme | ''>(''), [groupe, setGroupe] = useState(''), [retard, setRetard] = useState(false), [tout, setTout] = useState<Phase[]>([]), [nouvelle, setNouvelle] = useState(false), [qui, setQui] = useState('');
  const toutes = useMemo(() => demandes(s.dossiers, s.demarches, o.maintenant), [s.dossiers, s.demarches, o.maintenant]), enRetard = toutes.filter((l) => l.retard).length;
  const l = toutes.filter((k) => (!theme || demarche(k.x.code)?.theme === theme) && (!groupe || k.d.groupe_id === groupe) && (!retard || k.retard > 0) && simple(`${nomDe(k.d)} ${k.x.titre}`).includes(simple(q)));
  const par = new Map(s.dossiers.map((d) => [d.id, d])), finies = s.demarches.filter((x) => x.etat === 'finie' && x.finie_le && x.finie_le >= plusJours(auj, -30) && par.get(x.dossier_id)?.statut === 'actif'), actifs = s.dossiers.filter((d) => d.statut === 'actif'), choisie = nouvelle && actifs.find((d) => d.id === qui);
  const recus = (k: Ligne) => s.documents.filter((y) => y.demarche_id === k.x.id && !y.valide).length;
  const fermer = () => { setNouvelle(false); setQui(''); };
  return <main id="contenu" className="suivi demandes"><div className="titre"><div><h1>Demandes</h1><p className="date-jour">{toutes.length} en cours{enRetard > 0 && `, dont ${enRetard} en retard`}</p></div><button className="principal" disabled={!actifs.length} onClick={() => setNouvelle(true)}>Nouvelle demande</button></div>
    <div className="filtres"><label className="recherche"><Icone nom="loupe" /><input type="search" placeholder="Prénom, nom ou demande" aria-label="Chercher une demande" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <select aria-label="Thème" value={theme} onChange={(e) => setTheme(e.target.value as Theme | '')}><option value="">Tous les thèmes</option>{(Object.keys(THEMES) as Theme[]).map((t) => <option key={t} value={t}>{THEMES[t]}</option>)}</select>
      <select aria-label="Session" value={groupe} onChange={(e) => setGroupe(e.target.value)}><option value="">Toutes les sessions</option>{s.groupes.map((g) => <option key={g.id} value={g.id}>{g.nom}</option>)}</select>
      <button aria-pressed={retard} onClick={() => setRetard(!retard)}>En retard ({enRetard})</button></div>
    <div className="phases">{(Object.keys(PHASES) as Phase[]).map((p) => { const c = l.filter((k) => k.phase === p), vus = tout.includes(p) ? c : c.slice(0, MAX); return <section key={p} className={`phase ${p}`} aria-label={PHASES[p]}><h2>{PHASES[p]} <span>{c.length}</span></h2>
      {c.length ? <ul>{vus.map((k) => <li key={k.x.id}><Link href={versDemande(k.x.id)} className={k.retard ? 'demande tard' : 'demande'}><strong>{k.x.titre}</strong><span>{nomDe(k.d)}</span><span className="demande-detail">{detail(k)}</span>{recus(k) > 0 && <span className="demande-recu"><Icone nom="fichier" /> {recus(k)} à vérifier</span>}{k.retard > 0 && <span className="demande-retard"><Icone nom="alerte" /> {k.retard} jour{k.retard > 1 ? 's' : ''} de retard</span>}<span className="demande-geste">{geste(k)} <Icone nom="droite" /></span></Link></li>)}</ul> : <Vide>{l.length || !toutes.length ? VIDES[p] : 'Rien avec ces filtres.'}</Vide>}
      {vus.length < c.length && <button onClick={() => setTout([...tout, p])}>Voir les {c.length - vus.length} autres</button>}</section>; })}</div>
    {finies.length > 0 && <details><summary>Terminées ces 30 derniers jours ({finies.length})</summary><ul className="taches">{finies.map((x) => <li key={x.id}><Icone nom="ok" taille={20} /><div><strong>{x.titre}</strong><span><Link href={versDemande(x.id)}>{nomDe(par.get(x.dossier_id)!)}</Link>, le {dateChiffres(x.finie_le!)}</span></div></li>)}</ul></details>}
    {nouvelle && !choisie && <Boite titre="Nouvelle demande" fermer={fermer}><label>Pour qui ?<select value={qui} onChange={(e) => setQui(e.target.value)}><option value="">Choisir une personne</option>{actifs.map((d) => <option key={d.id} value={d.id}>{nomDe(d)}</option>)}</select></label></Boite>}
    {choisie && <NouvelleDemarche dossier={choisie} fermer={fermer} />}</main>;
}

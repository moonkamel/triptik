'use client';
import { useMemo, useState } from 'react';
import { jourParis } from '@/lib/dates';
import { normaliserTelephone } from '@/lib/telephone';
import type { Groupe } from '@/lib/social/types';
import { Boite } from '../base';
import { useOutil } from '../outil';
import { nomDe } from './elements';
import { useSuivi } from './etat';

interface Personne { id: string; prenom: string; nom: string; telephone: string; email: string; candidat_id?: string }
/** « Prénom ; Nom ; Téléphone », une personne par ligne. Accepte aussi un copier-coller de tableur. */
export function lireListe(t: string): { personnes: Omit<Personne, 'id'>[]; refusees: number[] } {
  const personnes: Omit<Personne, 'id'>[] = [], refusees: number[] = [];
  t.split('\n').forEach((l, i) => { if (!l.trim()) return; const [prenom = '', nom = '', tel = ''] = l.split(/[;\t]/).map((x) => x.trim()), n = normaliserTelephone(tel); if (!prenom || !nom || prenom.length > 100 || nom.length > 100 || (tel && n === null)) refusees.push(i + 1); else personnes.push({ prenom, nom, telephone: n ?? '', email: '' }); });
  return { personnes, refusees };
}
export function Ajouter({ groupe, fermer }: { groupe: Groupe; fermer: () => void }) {
  const o = useOutil(), s = useSuivi(), auj = jourParis(o.maintenant), [g, setG] = useState(groupe.id), lie = s.groupes.find((x) => x.id === g)?.session_id === o.session.id;
  const integres = useMemo(() => { const deja = new Set(s.dossiers.map((d) => d.candidat_id)); return [...o.candidats.values()].filter((c) => c.etape === 'integre' && !deja.has(c.id)).sort((a, b) => a.nom.localeCompare(b.nom)); }, [o.candidats, s.dossiers]);
  const [mode, setMode] = useState<'integres' | 'une' | 'liste'>(lie && integres.length ? 'integres' : 'une'), [choix, setChoix] = useState<Set<string>>(new Set()), [une, setUne] = useState({ prenom: '', nom: '', telephone: '', email: '' }), [liste, setListe] = useState('');
  const [informe, setInforme] = useState(false), [le, setLe] = useState(auj), [enCours, setEnCours] = useState(false), [cles] = useState(() => new Map<string, string>());
  const cle = (k: string) => { if (!cles.has(k)) cles.set(k, crypto.randomUUID()); return cles.get(k)!; };
  const lue = lireListe(liste), tel = normaliserTelephone(une.telephone), m = mode === 'integres' && !lie ? 'une' : mode;
  const lignes: Personne[] = m === 'integres' ? integres.filter((c) => choix.has(c.id)).map((c) => ({ id: cle(c.id), candidat_id: c.id, prenom: c.prenom, nom: c.nom, telephone: c.telephone, email: c.email }))
    : m === 'une' ? (une.prenom.trim() && une.nom.trim() && tel !== null ? [{ id: cle('une'), prenom: une.prenom.trim(), nom: une.nom.trim(), telephone: tel, email: une.email.trim() }] : [])
    : lue.personnes.map((p, i) => ({ id: cle(`l${i}`), ...p }));
  const pret = lignes.length > 0 && informe && !!le && le <= auj && !(m === 'liste' && lue.refusees.length);
  async function valider() { setEnCours(true); const ok = await s.creer('suivi_dossiers', lignes.map((l) => ({ ...l, groupe_id: g, informe_le: le })), lignes.length > 1 ? `${lignes.length} dossiers ouverts` : 'Dossier ouvert'); setEnCours(false); if (ok) fermer(); }
  return <Boite titre="Ouvrir un dossier de suivi" fermer={fermer}>
    <label>Session<select value={g} onChange={(e) => setG(e.target.value)}>{s.groupes.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></label>
    <div className="segments" role="group" aria-label="Comment ajouter">{lie && <button aria-pressed={m === 'integres'} onClick={() => setMode('integres')}>Personnes intégrées</button>}<button aria-pressed={m === 'une'} onClick={() => setMode('une')}>Une personne</button><button aria-pressed={m === 'liste'} onClick={() => setMode('liste')}>Une liste</button></div>
    {m === 'integres' && (integres.length ? <><p className="rangee"><button onClick={() => setChoix(new Set(choix.size === integres.length ? [] : integres.map((c) => c.id)))}>{choix.size === integres.length ? 'Tout décocher' : 'Tout cocher'}</button><span>{choix.size} sur {integres.length}</span></p><ul className="choix-personnes">{integres.map((c) => <li key={c.id}><label className="case"><input type="checkbox" checked={choix.has(c.id)} onChange={() => { const n = new Set(choix); if (!n.delete(c.id)) n.add(c.id); setChoix(n); }} />{nomDe(c)}</label></li>)}</ul></> : <p>Toutes les personnes intégrées ont déjà un dossier, ou le comité n&apos;est pas validé.</p>)}
    {m === 'une' && <div className="grille-champs">{([['prenom', 'Prénom'], ['nom', 'Nom'], ['telephone', 'Téléphone'], ['email', 'Mail']] as const).map(([k, n]) => <label key={k}>{n}<input type={k === 'email' ? 'email' : 'text'} maxLength={100} value={une[k]} aria-invalid={(k === 'telephone' && tel === null) || undefined} onChange={(e) => setUne({ ...une, [k]: e.target.value })} /></label>)}</div>}
    {m === 'liste' && <><label>Prénom ; Nom ; Téléphone, une personne par ligne<textarea rows={6} value={liste} onChange={(e) => setListe(e.target.value)} placeholder={'Awa ; Exemple ; 06 39 98 00 01'} /></label><p role="status">{lue.personnes.length} personne{lue.personnes.length > 1 ? 's' : ''} lue{lue.personnes.length > 1 ? 's' : ''}{lue.refusees.length ? `. Ligne${lue.refusees.length > 1 ? 's' : ''} à corriger : ${lue.refusees.join(', ')}` : ''}</p></>}
    <fieldset><legend>Information</legend><label className="case"><input type="checkbox" checked={informe} onChange={(e) => setInforme(e.target.checked)} /> {lignes.length > 1 ? 'Chaque personne a' : 'La personne a'} reçu l&apos;information sur ses données et ne s&apos;y oppose pas.</label><label>Date de cette information<input type="date" max={auj} value={le} onChange={(e) => setLe(e.target.value)} /></label></fieldset>
    <footer><button onClick={fermer}>Annuler</button><button className="principal" disabled={!pret || enCours} onClick={() => void valider()}>{lignes.length > 1 ? `Ouvrir ${lignes.length} dossiers` : 'Ouvrir le dossier'}</button></footer>
  </Boite>;
}

'use client';
// Une seule barre : chercher une personne ou une page, ou noter en une phrase. Rien n'est enregistré sans la touche Entrée.
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { dateLongue } from '@/lib/dates';
import { majuscule } from '@/lib/messages';
import { comprendre, simple } from '@/lib/social/phrase';
import { TYPES_EVENEMENT, type Dossier } from '@/lib/social/types';
import { vigilance } from '@/lib/social/vigilance';
import { Icone } from './base';
import { useOutil } from './outil';
import { nomDe, Pastille, versDossier } from './suivi/elements';
import { useSuiviOuRien } from './suivi/etat';

/** Ouvre la barre depuis n'importe quel écran, avec un début de phrase. */
export const ouvrirBarre = (debut = '') => dispatchEvent(new CustomEvent('barre', { detail: debut }));
export interface Page { url: string; nom: string; icone: string }
interface Choix { cle: string; icone?: string; d?: Dossier; nom: string; detail?: string; faire: () => void }

export function Barre({ pages }: { pages: Page[] }) {
  const o = useOutil(), s = useSuiviOuRien(), route = useRouter(), boite = useRef<HTMLDialogElement>(null), champ = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState(''), [ouverte, setOuverte] = useState(false), [pos, setPos] = useState(0), [cle, setCle] = useState(''), occupe = useRef(false), retour = useRef<HTMLElement | null>(null);
  const [mac] = useState(() => /Mac|iPhone|iPad/.test(navigator.userAgent));
  useEffect(() => {
    const ouvrir = (debut: string) => { const d = boite.current!; if (d.open) return; retour.current = document.activeElement as HTMLElement; setQ(debut); setPos(0); setCle(crypto.randomUUID()); setOuverte(true); d.showModal(); champ.current?.focus(); };
    const e = (x: Event) => ouvrir((x as CustomEvent<string>).detail), k = (x: KeyboardEvent) => { if ((x.ctrlKey || x.metaKey) && !x.shiftKey && !x.altKey && x.key.toLowerCase() === 'k') { x.preventDefault(); if (!document.querySelector('dialog[open]')) ouvrir(''); } };
    addEventListener('barre', e); addEventListener('keydown', k); return () => { removeEventListener('barre', e); removeEventListener('keydown', k); };
  }, []);
  const fermer = (rendre = true) => { boite.current?.close(); setOuverte(false); setQ(''); if (rendre && retour.current?.isConnected) retour.current.focus({ preventScroll: true }); };
  const actifs = useMemo(() => s?.dossiers.filter((d) => d.statut === 'actif') ?? [], [s?.dossiers]);
  const note = s && q.trim() ? comprendre(q, actifs, o.maintenant) : null, alerte = note ? vigilance(q) : null, pret = !!note && !note.manque.length && !alerte?.bloque;

  async function noter(d: Dossier) {
    if (!note?.quand || occupe.current) return;
    occupe.current = true; const rdv = note.type === 'rdv';
    const ok = await s!.creer('suivi_evenements', [{ id: cle, dossier_id: d.id, type: note.type, quand: note.quand, texte: note.texte, fait: note.fait }], rdv ? `Rendez-vous noté : ${nomDe(d)}, ${dateLongue(note.quand)} à ${note.heure}` : `${TYPES_EVENEMENT[note.type]} noté : ${nomDe(d)}`, true);
    occupe.current = false; if (ok) fermer();
  }
  const choix: Choix[] = [], m = simple(q.trim()), mots = m.split(/\s+/).filter(Boolean), num = q.replace(/\D/g, '').replace(/^(33|0)/, ''), va = (url: string) => () => { fermer(false); route.push(url); };
  if (note) {
    const seulManque = note.manque.length === 1 && note.personnes.length > 1 && !alerte?.bloque;
    if (pret || seulManque) for (const d of note.personnes) choix.push({ cle: 'n' + d.id, d, nom: `Enregistrer : ${TYPES_EVENEMENT[note.type].toLowerCase()} avec ${nomDe(d)}`, faire: () => void noter(d) });
  }
  if (mots.length) {
    const va1 = (t: string, tel: string) => { const x = simple(t); return mots.every((k) => x.includes(k)) || (num.length > 3 && tel.includes(num)); };
    for (const d of s?.dossiers.filter((d) => va1(`${d.prenom} ${d.nom}`, d.telephone)).slice(0, 6) ?? []) choix.push({ cle: 'd' + d.id, d, nom: nomDe(d), detail: `Suivi, ${s!.groupes.find((g) => g.id === d.groupe_id)?.nom ?? ''}${d.statut === 'clos' ? ', clos' : ''}`, faire: va(versDossier(d.id)) });
    if (o.gere) for (const c of [...o.candidats.values()].filter((c) => va1(`${c.prenom} ${c.nom}`, c.telephone)).slice(0, 6)) choix.push({ cle: 'c' + c.id, icone: 'personne', nom: `${majuscule(c.prenom)} ${majuscule(c.nom)}`, detail: 'Recrutement', faire: () => { fermer(false); o.ouvrirFiche(c.id); } });
  }
  for (const p of pages) if (!mots.length || mots.every((k) => simple(p.nom).includes(k))) choix.push({ cle: p.url, icone: p.icone, nom: p.nom, detail: mots.length ? 'Page' : undefined, faire: va(p.url) });
  const ici = Math.min(pos, Math.max(0, choix.length - 1));
  const touche = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) choix[ici]?.faire(); }
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && choix.length) { e.preventDefault(); const n = (ici + (e.key === 'ArrowDown' ? 1 : choix.length - 1)) % choix.length; setPos(n); document.getElementById(`choix-${n}`)?.scrollIntoView({ block: 'nearest' }); }
  };
  const puces = note && [[TYPES_EVENEMENT[note.type], ''], [note.personnes.length === 1 ? nomDe(note.personnes[0]) : '', note.personnes.length > 1 ? 'Laquelle ?' : 'Qui ?'], [note.jour ? dateLongue(note.jour) : '', 'Quel jour ?'], ...(note.type === 'rdv' || note.heure ? [[note.heure ?? '', 'Quelle heure ?']] : []), ...(note.texte ? [[note.texte, '']] : [])];
  return <>
    <button className="ouvre-barre" onClick={() => ouvrirBarre()}><Icone nom="loupe" taille={20} /><span>{s ? 'Chercher ou noter : « rdv Awa jeudi 14h30 »' : 'Chercher une personne ou une page'}</span><kbd>{mac ? '⌘ K' : 'Ctrl K'}</kbd></button>
    <dialog ref={boite} className="barre" aria-label={s ? 'Chercher ou noter' : 'Chercher'} onCancel={(e) => { e.preventDefault(); fermer(); }} onMouseDown={(e) => { if (e.target === boite.current) fermer(); }}>{ouverte && <>
      <div className="barre-champ"><Icone nom="loupe" taille={22} /><input ref={champ} autoFocus value={q} maxLength={600} autoComplete="off" spellCheck={false} role="combobox" aria-expanded={choix.length > 0} aria-controls="barre-choix" aria-activedescendant={choix.length ? `choix-${ici}` : undefined} aria-label={s ? 'Chercher une personne, ou noter en une phrase' : 'Chercher une personne ou une page'} placeholder={s ? 'Un nom, une page, ou « appel Dalia, tout va bien »' : 'Un nom ou une page'} onChange={(e) => { setQ(e.target.value); setPos(0); }} onKeyDown={touche} /><button className="discret" aria-label="Fermer" onClick={() => fermer()}><Icone nom="non" /></button></div>
      {note && <div className="barre-note" role="status"><p className="rangee">{puces!.map(([v, m], i) => <span key={i} className={v ? 'puce' : 'puce vide-puce'}>{v || m}</span>)}</p>{alerte ? <p>{alerte.texte}</p> : note.manque.length > 0 ? <p>{note.manque.join(' · ')}</p> : <p>Relisez, puis appuyez sur Entrée.</p>}</div>}
      <div id="barre-choix" role="listbox" aria-label="Résultats" className="barre-choix">{choix.map((c, i) => <div key={c.cle} id={`choix-${i}`} role="option" aria-selected={i === ici} onClick={c.faire} onPointerMove={() => { if (i !== pos) setPos(i); }}>{c.d ? <Pastille d={c.d} /> : <span className="pastille"><Icone nom={c.icone ?? 'rien'} taille={20} /></span>}<strong>{c.nom}</strong>{c.detail && <span>{c.detail}</span>}</div>)}</div>
      {!choix.length && !note && <p className="vide">Aucun résultat.</p>}
      {s && !q && <p className="barre-aide">Essayez : {['rdv Awa jeudi 14h30', 'appel Dalia, tout va bien'].map((x) => <button key={x} className="lien" onClick={() => { setQ(x); champ.current?.focus(); }}>{x}</button>)}</p>}
    </>}</dialog>
  </>;
}

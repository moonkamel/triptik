'use client';
// Page ouverte par la personne suivie, sur son téléphone, sans compte. Elle peut envoyer, jamais relire.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icone } from '@/composants/base';
import { alleger } from '@/lib/image';
import { TAILLE_MAX } from '@/lib/social/depot';
import './depot.css';

interface Piece { t: string; n: number }
const ERREURS: Record<string, string> = { LIEN_EXPIRE: 'Ce lien ne marche plus. Demandez-en un nouveau.', TROP: 'Vous avez envoyé beaucoup de fichiers. Appelez-nous pour la suite.', TROP_LOURD: 'Ce fichier est trop lourd. Prenez plutôt une photo.', TYPE_REFUSE: 'Envoyez une photo ou un PDF.' };
export default function Depot() {
  const jeton = useRef(''), [etat, setEtat] = useState<'attente' | 'pret' | 'expire' | 'panne'>('attente'), [pieces, setPieces] = useState<Piece[]>([]), [fin, setFin] = useState('');
  const lire = useCallback(async () => {
    setEtat('attente'); jeton.current = location.hash.slice(1);
    try {
      const r = await fetch('/api/depot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jeton: jeton.current }) });
      if (r.status === 404) return setEtat('expire'); if (!r.ok) return setEtat('panne');
      const d = await r.json(); setPieces(d.pieces); setFin(new Date(d.expire).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' })); setEtat('pret');
    } catch { setEtat('panne'); }
  }, []);
  useEffect(() => { void lire(); addEventListener('hashchange', lire); return () => removeEventListener('hashchange', lire); }, [lire]);
  const recus = pieces.filter((p) => p.n).length;
  return <main className="envoi-papiers"><p className="marque">Triptik<i aria-hidden="true" /></p>
    {etat === 'attente' ? <p role="status">Un instant…</p> : etat === 'expire' ? <><h1>Ce lien ne marche plus</h1><p>Demandez un nouveau lien à la personne qui vous accompagne.</p></> : etat === 'panne' ? <><h1>La connexion a échoué</h1><p>Vérifiez votre réseau.</p><button className="principal" onClick={() => void lire()}>Réessayer</button></>
      : <><h1>Envoyer vos papiers</h1><p>Prenez chaque papier en photo, à plat, avec de la lumière.</p><p className="depot-compte" role="status">{recus === pieces.length ? 'Tout est envoyé. Merci !' : `${recus} sur ${pieces.length} envoyé${recus > 1 ? 's' : ''}`}</p>
        <ul>{pieces.map((p, i) => <Papier key={i} p={p} rang={i} jeton={jeton} fait={() => setPieces((l) => l.map((k, j) => (j === i ? { ...k, n: k.n + 1 } : k)))} expire={() => setEtat('expire')} />)}</ul>
        <section className="depot-infos"><h2>À savoir</h2><p>Le lien marche jusqu&apos;au {fin}. Vous pouvez revenir plus tard.</p><p>Seule la personne qui vous accompagne ouvre vos papiers. Ils s&apos;effacent au bout de 90 jours, sauf si une démarche en a encore besoin.</p><p>N&apos;envoyez pas de papier médical, ni votre carte Vitale.</p><p>Vous préférez les apporter ? C&apos;est possible aussi.</p></section></>}</main>;
}
function Papier({ p, rang, jeton, fait, expire }: { p: Piece; rang: number; jeton: { current: string }; fait: () => void; expire: () => void }) {
  const champ = useRef<HTMLInputElement>(null), id = useRef(''), [f, setF] = useState<{ b: Blob; url: string; nom: string } | null>(null), [etat, setEtat] = useState<'' | 'lecture' | 'envoi'>(''), [erreur, setErreur] = useState('');
  useEffect(() => () => { if (f?.url) URL.revokeObjectURL(f.url); }, [f]);
  async function choisir(x?: File) {
    if (champ.current) champ.current.value = ''; if (!x) return; setErreur(''); setEtat('lecture');
    try {
      const pdf = x.type === 'application/pdf', b = pdf ? x : await alleger(x);
      if (b.size > TAILLE_MAX) setErreur(ERREURS.TROP_LOURD); else { id.current = crypto.randomUUID(); setF({ b, url: pdf ? '' : URL.createObjectURL(b), nom: x.name }); }
    } catch { setErreur(ERREURS.TYPE_REFUSE); }
    setEtat('');
  }
  // Le même numéro sert si l'on recommence : un double appui ou une coupure n'ajoute pas deux fois le papier.
  async function envoyer() {
    if (!f || etat) return; setEtat('envoi'); setErreur('');
    const d = new FormData(); d.set('jeton', jeton.current); d.set('id', id.current); d.set('rang', String(rang)); d.set('fichier', f.b, 'papier');
    try {
      const r = await fetch('/api/depot/fichier', { method: 'POST', body: d });
      if (r.ok) { setF(null); fait(); } else { const e = (await r.json().catch(() => ({}))).erreur; if (e === 'LIEN_EXPIRE') return expire(); setErreur(ERREURS[e] ?? "L'envoi a échoué. Réessayez."); }
    } catch { setErreur("L'envoi a échoué. Vérifiez votre réseau, puis réessayez."); }
    setEtat('');
  }
  return <li className={p.n ? 'fait' : ''}><h2>{p.n > 0 && <Icone nom="ok" taille={22} />}{p.t}</h2>{p.n > 0 && !f && <p>Envoyé{p.n > 1 ? `, ${p.n} pages` : ''}</p>}
    <input ref={champ} type="file" accept="image/*,application/pdf" hidden aria-label={`Choisir : ${p.t}`} onChange={(e) => void choisir(e.target.files?.[0])} />
    {f ? <>{f.url ? <img src={f.url} alt="Votre photo, avant l'envoi" /> : <p className="depot-pdf"><Icone nom="document" taille={22} /> {f.nom}</p>}{f.url && <p>On lit bien tout le texte ?</p>}<div className="depot-choix"><button disabled={!!etat} onClick={() => champ.current?.click()}>Reprendre</button><button className="principal" disabled={!!etat} onClick={() => void envoyer()}>{etat === 'envoi' ? 'Envoi…' : 'Envoyer'}</button></div></>
      : <button className={p.n ? '' : 'principal'} disabled={!!etat} aria-label={`${p.n ? 'Ajouter une page' : 'Prendre une photo ou choisir un fichier'} : ${p.t}`} onClick={() => champ.current?.click()}>{etat === 'lecture' ? 'Un instant…' : p.n ? 'Ajouter une page' : 'Photo ou fichier'}</button>}
    {erreur && <p className="alerte" role="alert"><Icone nom="alerte" /> {erreur}</p>}</li>;
}

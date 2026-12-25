'use client';
// Page ouverte par la personne suivie, sur son téléphone, sans compte. Elle peut envoyer, jamais relire.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icone } from '@/composants/base';
import { enJpeg, ouvrirPhoto } from '@/lib/image';
import { NET_MIN, scanner, tournerImage, type Image4, type Point, type Scan } from '@/lib/scanner';
import { TAILLE_MAX } from '@/lib/social/depot';
import { Coins } from './coins';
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
      : <><h1>Envoyer vos papiers</h1><p>Prenez chaque papier en photo, en entier. Même plié ou courbé, il sera remis à plat.</p><p className="depot-compte" role="status">{recus === pieces.length ? 'Tout est envoyé. Merci !' : `${recus} sur ${pieces.length} envoyé${recus > 1 ? 's' : ''}`}</p>
        <ul>{pieces.map((p, i) => <Papier key={i} p={p} rang={i} jeton={jeton} fait={() => setPieces((l) => l.map((k, j) => (j === i ? { ...k, n: k.n + 1 } : k)))} expire={() => setEtat('expire')} />)}</ul>
        <section className="depot-infos"><h2>À savoir</h2><p>Le lien marche jusqu&apos;au {fin}. Vous pouvez revenir plus tard.</p><p>Seule la personne qui vous accompagne ouvre vos papiers. Ils s&apos;effacent au bout de 90 jours, sauf si une démarche en a encore besoin.</p><p>N&apos;envoyez pas de papier médical, ni votre carte Vitale.</p><p>Vous préférez les apporter ? C&apos;est possible aussi.</p></section></>}</main>;
}
interface Choix { b: Blob; url: string; nom: string; photo?: Image4; scan?: Image4; coins?: Point[]; trouve?: boolean; flou?: boolean }
const pause = () => new Promise<void>((r) => setTimeout(r, 20));
function Papier({ p, rang, jeton, fait, expire }: { p: Piece; rang: number; jeton: { current: string }; fait: () => void; expire: () => void }) {
  const champ = useRef<HTMLInputElement>(null), id = useRef(''), [f, setF] = useState<Choix | null>(null), [etat, setEtat] = useState<'' | 'lecture' | 'envoi'>(''), [erreur, setErreur] = useState(''), [reglage, setReglage] = useState('');
  useEffect(() => () => { if (f?.url) URL.revokeObjectURL(f.url); }, [f]);
  useEffect(() => () => { if (reglage) URL.revokeObjectURL(reglage); }, [reglage]);
  const poser = (x: Omit<Choix, 'url'>) => { if (x.b.size > TAILLE_MAX) return setErreur(ERREURS.TROP_LOURD); id.current = crypto.randomUUID(); setF({ ...x, url: x.b.type === 'image/jpeg' ? URL.createObjectURL(x.b) : '' }); };
  const occuper = async (g: () => Promise<void>) => { setErreur(''); setEtat('lecture'); await pause(); try { await g(); } catch { setErreur(ERREURS.TYPE_REFUSE); } setEtat(''); };
  /** Si le scanner échoue, la photo d'origine reste utilisable. */
  const numeriser = async (photo: Image4, nom: string, coins?: Point[]) => {
    let r: Scan | null = null; try { r = await scanner(photo, coins, pause); } catch { /* photo gardée telle quelle */ }
    poser(r ? { b: await enJpeg(r.im), nom, photo, scan: r.im, coins: r.cadre.coins, trouve: r.cadre.trouve, flou: r.net < NET_MIN } : { b: await enJpeg(photo), nom, photo });
  };
  const choisir = (x?: File) => { if (champ.current) champ.current.value = ''; if (x) void occuper(async () => { if (x.type === 'application/pdf') poser({ b: x, nom: x.name }); else await numeriser(await ouvrirPhoto(x), x.name); }); };
  const regler = () => void occuper(async () => setReglage(URL.createObjectURL(await enJpeg(f!.photo!))));
  const tourner = () => void occuper(async () => { const s = tournerImage(f!.scan!); poser({ ...f!, b: await enJpeg(s), scan: s }); });
  const origine = () => void occuper(async () => poser({ b: await enJpeg(f!.photo!), nom: f!.nom, photo: f!.photo }));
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
    {f && reglage ? <Coins url={reglage} photo={f.photo!} depart={f.coins} fermer={() => setReglage('')} valider={(c) => { setReglage(''); void occuper(() => numeriser(f.photo!, f.nom, c)); }} />
      : f ? <>{f.url ? <img src={f.url} alt="Votre papier, avant l'envoi" /> : <p className="depot-pdf"><Icone nom="document" taille={22} /> {f.nom}</p>}
      {f.flou && <p className="alerte" role="alert"><Icone nom="alerte" /> La photo est floue. Mieux vaut la reprendre.</p>}{f.trouve === false && <p className="alerte"><Icone nom="alerte" /> Les bords du papier ne se voient pas bien. Placez les coins vous-même.</p>}
      {f.photo && <div className="depot-outils"><button disabled={!!etat} onClick={regler}>{f.scan ? 'Placer les coins' : 'Remettre à plat'}</button>{f.scan && <><button disabled={!!etat} onClick={tourner}>Tourner</button><button disabled={!!etat} onClick={origine}>Photo d&apos;origine</button></>}</div>}
      {etat === 'lecture' ? <p role="status">On remet votre papier à plat…</p> : f.url && <p>On lit bien tout le texte ?</p>}<div className="depot-choix"><button disabled={!!etat} onClick={() => champ.current?.click()}>Reprendre</button><button className="principal" disabled={!!etat} onClick={() => void envoyer()}>{etat === 'envoi' ? 'Envoi…' : 'Envoyer'}</button></div></>
      : <button className={p.n ? '' : 'principal'} disabled={!!etat} aria-label={`${p.n ? 'Ajouter une page' : 'Prendre une photo ou choisir un fichier'} : ${p.t}`} onClick={() => champ.current?.click()}>{etat === 'lecture' ? 'On remet votre papier à plat…' : p.n ? 'Ajouter une page' : 'Photo ou fichier'}</button>}
    {erreur && <p className="alerte" role="alert"><Icone nom="alerte" /> {erreur}</p>}</li>;
}

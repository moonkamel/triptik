'use client';
import { useState } from 'react';
import { Etiquette, Icone } from '@/composants/base';
import { Courrier } from '@/composants/suivi/courrier';
import { LigneCerfa } from '@/composants/suivi/elements';
import { CERFA, VERIFIE_LE } from '@/lib/social/catalogue';
import { LETTRES, type Lettre } from '@/lib/social/lettres';
import { dateChiffres } from '@/lib/dates';

type Verdict = 'ok' | 'change' | 'absent';
export default function Documents() {
  const [lettre, setLettre] = useState<Lettre | null>(null), [v, setV] = useState<Record<string, Verdict> | null>(null), [enCours, setEnCours] = useState(false);
  async function controler() {
    setEnCours(true); const r: Record<string, Verdict> = {}, file = Object.keys(CERFA);
    await Promise.all(Array.from({ length: 4 }, async () => { for (let n = file.shift(); n; n = file.shift()) try { const x = await fetch('/api/cerfa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ numero: n, controle: true }) }); r[n] = !x.ok ? 'absent' : (await x.json()).aJour ? 'ok' : 'change'; } catch { r[n] = 'absent'; } }));
    setV(r); setEnCours(false);
  }
  const de = (x: Verdict) => Object.keys(v ?? {}).filter((n) => v![n] === x).map((n) => CERFA[n].titre);
  return <main id="contenu" className="suivi"><div className="titre"><h1>Documents</h1></div>
    <div className="deux-colonnes haut"><section className="bloc"><h2>Formulaires officiels</h2><p>Toujours pris sur le site de l&apos;administration. Relus le {dateChiffres(VERIFIE_LE)}.</p>
      <p className="rangee"><button disabled={enCours} onClick={() => void controler()}><Icone nom="retour" /> {enCours ? 'Vérification…' : 'Vérifier les versions'}</button>{v && !de('change').length && !de('absent').length && <Etiquette ton="vert" icone="ok">Tout est à jour</Etiquette>}</p>
      <div role="status">{de('change').length > 0 && <p className="alerte"><Icone nom="alerte" /> Nouvelle version : {de('change').join(', ')}. Vous pouvez l&apos;utiliser. Relisez bien le préremplissage.</p>}{de('absent').length > 0 && <p className="alerte"><Icone nom="alerte" /> Pas de réponse pour : {de('absent').join(', ')}. Réessayez plus tard.</p>}</div>
      <ul className="docs">{Object.keys(CERFA).map((n) => <LigneCerfa key={n} n={n} />)}</ul></section>
      <section className="bloc"><h2>Courriers types</h2><p>À relire et compléter. L&apos;outil n&apos;envoie rien.</p><ul className="docs">{LETTRES.map((l) => <li key={l.code} className="ligne-doc"><Icone nom="mail" taille={20} /><span><strong>{l.titre}</strong><small>{l.quand}</small></span><button onClick={() => setLettre(l)}>Préparer</button></li>)}</ul></section></div>
    {lettre && <Courrier key={lettre.code} lettre={lettre} fermer={() => setLettre(null)} />}</main>;
}

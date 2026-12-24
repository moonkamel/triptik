'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { analyser, associer, CHAMPS, lireCsv, normaliser, preparerEnvoi, type Champ, type Colonnes, type Fichier, type LigneApercu } from '@/lib/import';
import { sb } from '@/lib/supabase';
import { afficherTelephone } from '@/lib/telephone';
import { Icone } from './base';
import { texteErreur, useOutil } from './outil';

/** Le fichier est lu et trié ici, dans le navigateur. Le serveur ne reçoit que les champs gardés. */
export function Importer() {
  const o = useOutil(), route = useRouter(), champ = useRef<HTMLInputElement>(null);
  const [memoire, setMemoire] = useState<Record<string, string>>({}), [survol, setSurvol] = useState(false), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  const [f, setF] = useState<Fichier | null>(null), [col, setCol] = useState<Colonnes | null>(null), [manuel, setManuel] = useState<Partial<Record<Champ, string>>>({}), [choix, setChoix] = useState(new Map<number, boolean>());
  useEffect(() => { void sb.from('correspondances').select('*').then(({ data }) => setMemoire(Object.fromEntries((data ?? []).map((x) => [x.champ, x.colonne])))); }, []);

  async function lire(fichier?: File) {
    setErreur('');
    if (!fichier) return;
    if (fichier.size > 20e6) return setErreur('Ce fichier est trop gros.');
    const octets = await fichier.arrayBuffer();
    let t = new TextDecoder('utf-8').decode(octets);
    if (t.includes('\ufffd')) t = new TextDecoder('windows-1252').decode(octets);
    const x = lireCsv(t);
    if (x.entetes.length < 2 || !x.lignes.length) return setErreur("Ce fichier n'est pas un export Tally lisible. Choisissez l'export au format CSV.");
    setF(x); setCol(associer(x.entetes, memoire)); setManuel({}); setChoix(new Map());
  }
  if (!f || !col) return (
    <div className={survol ? 'depot survol' : 'depot'} onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)} onDrop={(e) => { e.preventDefault(); setSurvol(false); void lire(e.dataTransfer.files[0]); }}>
      <Icone nom="fichier" taille={40} /><h1>Glissez ici le fichier Tally</h1>
      <button className="principal" onClick={() => champ.current!.click()}>Choisir le fichier</button>
      <input ref={champ} type="file" accept=".csv,text/csv" hidden data-test="fichier" onChange={(e) => { void lire(e.target.files?.[0]); e.target.value = ''; }} />
      <p>Le tri se fait sur cet ordinateur. Les données sensibles n&apos;en sortent pas.</p>{erreur && <p className="alerte" role="alert">{erreur}</p>}
    </div>);

  const reste = col.manquantes.filter((c) => !manuel[c]);
  const complet: Colonnes = { ...col, corr: { ...col.corr } };
  for (const [c, n] of Object.entries(manuel)) if (n && n !== '-') complet.corr[c as Champ] = f.entetes.indexOf(n);
  if (reste.length || (col.manquantes.length && !col.manquantes.every((c) => manuel[c]))) return (
    <section className="carte etroite"><h1>Quelques colonnes ont changé de nom</h1><p>Indiquez où se trouve chaque information. L&apos;outil s&apos;en souviendra.</p>
      {col.manquantes.map((c) => <label key={c}>{CHAMPS.find((x) => x.champ === c)!.nom}<select value={manuel[c] ?? ''} onChange={(e) => setManuel({ ...manuel, [c]: e.target.value })}><option value="">Choisir la colonne</option>{col.inconnues.map((n) => <option key={n}>{n}</option>)}<option value="-">Absente du fichier</option></select></label>)}
      <button onClick={() => setF(null)}>Choisir un autre fichier</button></section>);

  const lignes = analyser(f, complet, o.session.date_rentree, [...o.candidats.values()]);
  const nb = (e: LigneApercu['etat']) => lignes.filter((l) => l.etat === e).length;
  const doutes = lignes.filter((l) => l.etat === 'doute'), aRegarder = lignes.filter((l) => l.raisons.length && (l.etat === 'nouveau' || (l.etat === 'doute' && choix.get(l.numero)))), illisibles = lignes.filter((l) => l.telephoneIllisible && l.etat !== 'connu');
  const envoi = preparerEnvoi(lignes, new Set([...choix].filter(([, v]) => v).map(([k]) => k))), tranche = doutes.every((d) => choix.has(d.numero));
  const inconnues = complet.inconnues.filter((n) => !Object.values(manuel).includes(n));
  const s = (n: number) => (n > 1 ? 's' : '');

  async function valider() {
    if (occupe) return;
    setOccupe(true); setErreur('');
    const aRetenir = Object.entries(manuel).filter(([, n]) => n !== '-').map(([c, n]) => ({ champ: c, colonne: normaliser(n!) }));
    if (aRetenir.length) await sb.from('correspondances').upsert(aRetenir);
    const { data, error } = await sb.rpc('importer', { p_session: o.session.id, p_lignes: envoi });
    setOccupe(false);
    if (error) return setErreur(texteErreur(error.message));
    await o.recharger(); o.dire(`${data.ajoutes} candidat${s(data.ajoutes)} ajouté${s(data.ajoutes)}`); route.push('/');
  }
  return (
    <section className="carte apercu">
      <h1>{nb('nouveau')} nouveau{nb('nouveau') > 1 ? 'x' : ''}, {nb('connu')} déjà connu{s(nb('connu'))}, {doutes.length} à vérifier</h1>
      {nb('vide') > 0 && <p>{nb('vide')} ligne{s(nb('vide'))} sans nom, ignorée{s(nb('vide'))}.</p>}
      {doutes.length > 0 && <div><h2>Est-ce la même personne ?</h2><ul className="liste-choix">{doutes.map((l) => <li key={l.numero}><span><strong>{l.donnees.prenom} {l.donnees.nom}</strong>, {afficherTelephone(l.donnees.telephone) || 'sans téléphone'}<br /><small>{l.pourquoi}</small></span>
        <span className="segments"><button aria-pressed={choix.get(l.numero) === false} onClick={() => setChoix(new Map(choix).set(l.numero, false))}>Même personne, ignorer</button><button aria-pressed={choix.get(l.numero) === true} onClick={() => setChoix(new Map(choix).set(l.numero, true))}>Nouvelle personne</button></span></li>)}</ul></div>}
      {aRegarder.length > 0 && <div><h2>{aRegarder.length} dossier{s(aRegarder.length)} à regarder dans Salesforce</h2><p>Notez-les maintenant : la raison ne sera plus affichée ensuite. Personne n&apos;est écarté.</p>
        <ul className="liste-simple" data-test="raisons">{aRegarder.map((l) => <li key={l.numero}><strong>{l.donnees.prenom} {l.donnees.nom}</strong> : {l.raisons.join(', ')}</li>)}</ul></div>}
      {illisibles.length > 0 && <div><h2>Téléphone illisible</h2><p>À corriger ensuite dans la fiche : {illisibles.map((l) => `${l.donnees.prenom} ${l.donnees.nom}`).join(', ')}.</p></div>}
      <div className="deux-colonnes"><div className="garde"><h2>Gardé</h2><p>{CHAMPS.filter((c) => complet.corr[c.champ] !== undefined).map((c) => c.nom).join(', ')}.</p></div>
        <div className="ignore"><h2>Ignoré, reste sur cet ordinateur</h2><p>{complet.ignorees.join(', ')}.</p>{inconnues.length > 0 && <p><strong>Colonnes inconnues, non enregistrées :</strong> {inconnues.join(', ')}.</p>}</div></div>
      {erreur && <p className="alerte" role="alert">{erreur}</p>}
      <footer><button onClick={() => setF(null)}>Annuler</button><button className="principal" disabled={!tranche || !envoi.length || occupe} onClick={valider}>{!tranche ? "Répondez d'abord aux doutes" : envoi.length ? `Ajouter ${envoi.length} candidat${s(envoi.length)}` : 'Rien à ajouter'}</button></footer>
    </section>);
}

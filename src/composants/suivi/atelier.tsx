'use client';
// Une demande, sur un seul écran : informations, papiers, documents préremplis, envoi, réponse. L'outil prépare, une personne envoie.
import Link from 'next/link';
import { useState } from 'react';
import { dateChiffres, jourParis, plusJours } from '@/lib/dates';
import { CERFA, CONTACTS, demarche, lienCerfa, lienFiche, PORTAILS } from '@/lib/social/catalogue';
import { CHAMPS, estRemplissable, remplir } from '@/lib/social/cerfa';
import { documents as documentsDe, messagePapiers, mots as motsDe, PHASES, phase, reference } from '@/lib/social/demande';
import { assembler } from '@/lib/social/imprimer';
import { aCompleter, composerLettre, LETTRES, type Lettre } from '@/lib/social/lettres';
import { etatDemarche } from '@/lib/social/parcours';
import { ouverte, type Demarche, type Dossier } from '@/lib/social/types';
import { Boite, Copier, Etiquette, Icone } from '../base';
import { useOutil } from '../outil';
import { estRefusee, useGestes } from './actions';
import { Courrier, useMots } from './courrier';
import { CarteContact, ChampsInfos, CHANGE, Confidentiel, Externe, Guide, infosDepart, interdit, LienDossier, NOMS_INFOS, Pastille, RELIRE, telecharger, TexteLibre, useInfos, vierge } from './elements';
import { useSuivi } from './etat';
import { ListePapiers, NouveauLien } from './papiers';
import { Prevenir, useSignature } from './prevenir';

const TON = { preparer: 'gris', prete: 'vert', envoyee: 'bleu', bloquee: 'orange' } as const, UNE = { preparer: 'À préparer', prete: 'Prête à envoyer', envoyee: 'Envoyée', bloquee: 'Bloquée' } as const satisfies Record<keyof typeof PHASES, string>;
const MOYENS = ['en ligne', 'par courrier', 'au guichet', 'par mail'], RAPPEL = 30, MAIL = LETTRES.find((l) => l.code === 'mail-envoi')!;
const jma = (j: string) => j.split('-').reverse().join('/');

export function Atelier({ x, d }: { x: Demarche; d: Dossier }) {
  const o = useOutil(), g = useGestes(), base = useMots(), [moi, tel] = useSignature(), auj = jourParis(o.maintenant), m = demarche(x.code), docs = documentsDe(x.code), [infos, setInfos] = useInfos(d);
  const [occupe, setOccupe] = useState(false), [cree, setCree] = useState(''), [dit, setDit] = useState(''), [textes, setTextes] = useState<Record<string, string>>({}), [lettre, setLettre] = useState<{ l: Lettre; mail?: boolean } | null>(null), [guide, setGuide] = useState(false), [papiersA, setPapiersA] = useState(false), [lien, setLien] = useState(false), documents = useSuivi().documents.filter((k) => k.demarche_id === x.id);
  const p = phase(x), ouvre = ouverte(x), refusee = estRefusee(x), { papiers, etapes } = etatDemarche(x), manque = papiers.filter((k) => !k.fait), vide = NOMS_INFOS.filter(([k]) => k !== 'complement' && !infos[k].trim()).length;
  const faire = async (f: () => Promise<boolean>) => { if (occupe) return; setOccupe(true); await f(); setOccupe(false); };
  const v = motsDe(x, d, infos, base(d), dateChiffres), texte = (l: Lettre) => textes[l.code] ?? composerLettre(l, v);
  // La lettre qui part avec les formulaires est celle qui liste les pièces.
  const jointe = docs.lettres.find((l) => l.corps.includes('{pieces}') && l.code !== 'mail-envoi' && (docs.cerfa.length || l.code !== 'envoi')) ?? null, aJoindre = docs.cerfa.filter(estRemplissable), reste = jointe ? aCompleter(texte(jointe)) : 0;
  async function preparer(quoi: string, f: () => Promise<boolean>) {
    if (cree) return; setCree(quoi); setDit('');
    try { setDit((await f()) ? `Téléchargé. ${RELIRE}` : `Téléchargé. ${CHANGE}`); } catch { o.dire('Le site officiel ne répond pas. Ouvrez le formulaire vierge ou réessayez plus tard.', { erreur: true }); }
    setCree('');
  }
  const un = async (n: string) => { const f = await vierge(n), r = await remplir(f.pdf, n, infos, f.aJour); return { pdf: r.pdf, ok: f.aJour && !r.manques.length }; };
  const seul = (n: string) => preparer(n, async () => { const r = await un(n); telecharger(r.pdf, `cerfa-${n}.pdf`); return r.ok; });
  const tous = () => preparer('tout', async () => { const r = await Promise.all(aJoindre.map(un)); telecharger(await assembler(jointe && texte(jointe), r.map((k) => k.pdf)), 'dossier-a-imprimer.pdf'); return r.every((k) => k.ok); });
  const copies: [string, string][] = NOMS_INFOS.map(([k, n]) => [n, k === 'naissance' ? jma(infos.naissance) : infos[k]] as [string, string]).filter(([, t]) => t);
  const ligne = (l: Lettre) => { const n = aCompleter(texte(l)); return <li key={l.code} className="ligne-doc"><Icone nom="mail" taille={20} /><span><strong>{l.titre}</strong><small>{n ? `${n} partie${n > 1 ? 's' : ''} à compléter` : 'Prête'}. {l.quand}</small></span><button onClick={() => setLettre({ l })}>Relire</button></li>; };
  let etape = 0;
  return <main id="contenu" className="suivi atelier">
    <p className="retour"><Link href="/suivi/demandes"><Icone nom="gauche" /> Toutes les demandes</Link></p>
    <header className="tete-dossier"><Pastille d={d} grande /><div><h1>{x.titre}</h1><p className="rangee"><LienDossier d={d} /><Etiquette ton={ouvre ? TON[p] : 'vert'}>{ouvre ? (refusee ? 'Refusée' : UNE[p]) : x.etat === 'finie' ? 'Terminée' : 'Abandonnée'}</Etiquette>{ouvre && x.echeance && <span>{p === 'envoyee' ? 'Rappel' : refusee ? 'Recours avant' : 'Échéance'} le {dateChiffres(x.echeance)}</span>}</p></div>{m && <button onClick={() => setGuide(true)}><Icone nom="document" /> Guide</button>}</header>
    {m?.attention && <p className="alerte"><Icone nom="alerte" /> {m.attention}</p>}
    {!ouvre && <section className="suite"><div><strong>{x.etat === 'finie' ? `Terminée${x.finie_le ? ` le ${dateChiffres(x.finie_le)}` : ''}` : 'Demande abandonnée'}</strong></div><button disabled={occupe} onClick={() => void faire(() => g.maj(x, { etat: x.deposee_le ? 'deposee' : 'a_preparer', finie_le: null }, 'Demande rouverte'))}>Rouvrir</button></section>}
    {ouvre && p === 'envoyee' && <Reponse x={x} auj={auj} delai={m?.reponse?.texte} occupe={occupe} faire={faire} relance={() => setLettre({ l: docs.relance })} />}
    {ouvre && p === 'bloquee' && <section className="suite" aria-label="Situation"><div><p>{refusee ? 'Demande refusée' : 'Demande bloquée'}</p><strong>{refusee ? 'Vérifiez le délai écrit sur la décision, puis préparez le recours.' : 'Notez ce qui bloque, puis reprenez.'}</strong>{refusee && m?.refus && <p>{m.refus}</p>}</div><p className="rangee">{refusee && docs.recours && <button className="jaune" onClick={() => setLettre({ l: docs.recours! })}>Préparer le recours</button>}<button disabled={occupe} onClick={() => void faire(() => g.debloquer(x))}>{refusee ? 'Reprendre la demande' : 'Débloquée'}</button></p></section>}
    <div className="colonnes-dossier"><div>
      <section className="bloc"><h2><i>{++etape}</i> Informations</h2><p>À saisir une seule fois : elles vont dans tous les documents de cette personne.</p><Confidentiel />
        <ChampsInfos i={infos} changer={setInfos} /><p className="rangee"><span>{vide ? `${vide} information${vide > 1 ? 's' : ''} vide${vide > 1 ? 's' : ''}. Les cases resteront à remplir à la main.` : 'Tout est rempli.'}</span><button className="discret" onClick={() => setInfos(infosDepart(d))}>Effacer</button></p></section>
      {papiers.length > 0 && <section className="bloc"><h2><i>{++etape}</i> Papiers</h2><p>{manque.length ? 'Cochez les papiers que vous avez vus. Une ligne ne concerne pas la personne ? Cochez-la aussi.' : 'Tout est réuni.'}</p><div className="papiers">{papiers.map((k) => <button key={k.cle} aria-pressed={k.fait} disabled={occupe} onClick={() => void faire(() => g.cocher(x, k.cle))}>{k.fait && <Icone nom="ok" />}{k.texte}<span className="invisible">{k.fait ? ' : reçu' : ' : manquant'}</span></button>)}</div>
        {manque.length > 0 && <p className="rangee"><button onClick={() => setPapiersA(true)}><Icone nom="sms" /> Demander les papiers manquants</button>{ouvre && <button onClick={() => setLien(true)}><Icone nom="lien" /> Envoyer un lien de dépôt</button>}<button disabled={occupe} onClick={() => void faire(() => g.maj(x, { fait: [...new Set([...x.fait, ...papiers.map((k) => k.cle)])] }, 'Tous les papiers sont réunis'))}>Tout est réuni</button></p>}<ListePapiers d={d} docs={documents} /></section>}
      {(docs.cerfa.length > 0 || docs.lettres.length > 0) && <section className="bloc"><h2><i>{++etape}</i> Documents</h2><ul className="docs">
        {docs.cerfa.map((n) => <li key={n} className="ligne-doc"><Icone nom="document" taille={20} /><span><strong>{CERFA[n].titre}</strong><small>Cerfa n° {n}. {n in CHAMPS ? "Se complète à l'écran ou à la main." : 'Se complète à la main.'}</small></span>{estRemplissable(n) && <button className="principal" disabled={!!cree} onClick={() => void seul(n)}>{cree === n ? 'Préparation…' : 'Préremplir'}</button>}<Externe href={lienCerfa(n)} className="bouton">Vierge</Externe></li>)}
        {docs.lettres.map(ligne)}</ul>
        {aJoindre.length > 0 && <p className="rangee"><button className="principal ample" disabled={!!cree} onClick={() => void tous()}><Icone nom="fichier" /> {cree === 'tout' ? 'Préparation…' : jointe ? 'Tout imprimer : lettre et formulaires' : 'Tout imprimer'}</button>{reste > 0 && <span>{reste} partie{reste > 1 ? 's' : ''} de la lettre à compléter avant.</span>}</p>}
        {dit && <p role="status" className="reussi"><Icone nom="ok" /> {dit}</p>}</section>}
    </div><div>
      {ouvre && p !== 'envoyee' && <Envoyer x={x} auj={auj} manque={manque.length} refusee={refusee} occupe={occupe} faire={faire}>
        {!!m?.portails?.length && <><h3>En ligne</h3><p className="rangee">{m.portails.map((k) => <Externe key={k} href={PORTAILS[k].url} className="bouton">{PORTAILS[k].nom}</Externe>)}</p><details className="copies"><summary>Copier les informations pour le site</summary><div className="rangee">{copies.map(([n, t]) => <Copier key={n} texte={t}><Icone nom="copie" /> {n}</Copier>)}</div></details></>}
        {docs.contact && <><h3>Par courrier ou au guichet</h3><ul className="contacts-suivi"><CarteContact c={CONTACTS[docs.contact]} /></ul><p className="aide">C&apos;est l&apos;adresse de l&apos;accueil. Vérifiez l&apos;adresse d&apos;envoi du courrier.</p></>}
        <h3>Par mail</h3><p><button onClick={() => setLettre({ l: MAIL, mail: true })}><Icone nom="mail" /> Préparer le mail</button></p></Envoyer>}
      {etapes.length > 0 && <section className="bloc"><h2>Étapes</h2><ol className="parcours">{etapes.map((e) => <li key={e.cle}><button aria-pressed={e.fait} disabled={occupe || !ouvre} onClick={() => void faire(() => g.cocher(x, e.cle))}><i>{e.fait && <Icone nom="ok" />}</i>{e.texte}</button></li>)}</ol></section>}
      <section className="bloc"><h2>Note</h2><Note key={x.note} x={x} /></section>
    </div></div>
    {lettre && <Courrier key={lettre.l.code} lettre={lettre.l} dossier={d} depart={texte(lettre.l)} garder={(t) => setTextes((k) => ({ ...k, [lettre.l.code]: t }))} objet={lettre.mail ? `Demande : ${x.titre}` : undefined} fermer={() => setLettre(null)} />}
    {guide && m && <Boite titre={m.titre} fermer={() => setGuide(false)} large><Guide m={m} dossier={d} /></Boite>}
    {lien && <NouveauLien d={d} x={x} fermer={() => setLien(false)} />}
    {papiersA && <Prevenir d={d} titre={`Demander les papiers à ${infos.prenom || d.prenom}`} objet="Papiers à apporter" depart={messagePapiers(d, manque.map((k) => k.texte), moi, tel)} trace="Papiers manquants demandés" fermer={() => setPapiersA(false)} />}
  </main>;
}
/** Remontée à neuf quand la note change : un envoi ou une relance y ajoute une ligne. */
function Note({ x }: { x: Demarche }) {
  const g = useGestes(), [note, setNote] = useState(x.note), [occupe, setOccupe] = useState(false);
  return <><TexteLibre nom="Note de la demande" valeur={note} changer={setNote} lignes={4} exemple="Référence du dossier, raison du blocage…" />{note !== x.note && <button className="principal" disabled={interdit(note) || occupe} onClick={async () => { setOccupe(true); await g.maj(x, { note }, 'Note enregistrée'); setOccupe(false); }}>Enregistrer la note</button>}</>;
}
type Faire = (f: () => Promise<boolean>) => Promise<void>;
function Envoyer({ x, auj, manque, refusee, occupe, faire, children }: { x: Demarche; auj: string; manque: number; refusee: boolean; occupe: boolean; faire: Faire; children: React.ReactNode }) {
  const g = useGestes(), m = demarche(x.code), [jour, setJour] = useState(auj), [moyen, setMoyen] = useState(''), [ref, setRef] = useState(reference(x.note)), [rappel, setRappel] = useState(plusJours(auj, m?.reponse?.jours ?? RAPPEL));
  const ok = !!jour && jour > '2020' && jour <= auj && !!moyen && (!rappel || rappel > '2020') && !interdit(ref);
  return <section className="bloc envoyer"><h2>{refusee ? 'Envoyer le recours' : 'Envoyer'}</h2>{manque > 0 && !refusee && <p>Il manque encore {manque} papier{manque > 1 ? 's' : ''}.</p>}{children}
    <form onSubmit={(e) => { e.preventDefault(); if (ok) void faire(() => g.envoyer(x, { jour, moyen, ref: ref.trim(), rappel: rappel || null })); }}><h3>C&apos;est parti ? Notez-le</h3>
      <div className="grille-champs"><label>Comment<select required value={moyen} onChange={(e) => setMoyen(e.target.value)}><option value="">À choisir</option>{MOYENS.map((k) => <option key={k} value={k}>{k.charAt(0).toUpperCase() + k.slice(1)}</option>)}</select></label><label>Envoyée le<input type="date" required max={auj} value={jour} onChange={(e) => setJour(e.target.value)} /></label>
        <label>Référence du dossier<input maxLength={60} autoComplete="off" value={ref} onChange={(e) => setRef(e.target.value)} /></label><label>Me le rappeler le<input type="date" value={rappel} onChange={(e) => setRappel(e.target.value)} /></label></div>
      {interdit(ref) && <p className="alerte grave" role="alert"><Icone nom="alerte" /> Pas de numéro de sécurité sociale ici.</p>}<p className="aide">{m?.reponse?.texte ?? 'Pas de délai officiel dans la fiche : rappel proposé dans 30 jours.'}</p>
      <button className="principal ample" disabled={!ok || occupe}>{refusee ? 'Recours envoyé' : 'Demande envoyée'}</button></form></section>;
}
function Reponse({ x, auj, delai, occupe, faire, relance }: { x: Demarche; auj: string; delai?: string; occupe: boolean; faire: Faire; relance: () => void }) {
  const g = useGestes(), [refus, setRefus] = useState(false), [limite, setLimite] = useState(''), tard = !!x.echeance && x.echeance < auj;
  return <section className="suite reponse" aria-label="Réponse"><div><p>{x.deposee_le ? `Envoyée le ${dateChiffres(x.deposee_le)}` : 'Envoyée'}{reference(x.note) && `, référence ${reference(x.note)}`}</p><strong>{tard ? 'Pas de réponse ? Il est temps de relancer.' : 'Une réponse est arrivée ?'}</strong>{delai && <p>{delai}</p>}</div>
    <p className="rangee"><button className={tard ? '' : 'jaune'} disabled={occupe} onClick={() => void faire(() => g.accorder(x))}>Accordée</button><button aria-expanded={refus} disabled={occupe} onClick={() => setRefus(!refus)}>Refusée</button><button disabled={occupe} onClick={() => void faire(() => g.completer(x))}>Il manque un papier</button></p>
    {refus && <form className="refus" onSubmit={(e) => { e.preventDefault(); void faire(() => g.refuser(x, limite || null)); }}><label>Date limite du recours, écrite sur la décision<input type="date" min={auj} value={limite} onChange={(e) => setLimite(e.target.value)} /></label><button className="jaune" disabled={occupe}>Noter le refus</button></form>}
    <p className="rangee"><button className={tard ? 'jaune' : ''} onClick={relance}>Préparer une relance</button><button disabled={occupe} onClick={() => void faire(() => g.relancer(x))}>J&apos;ai relancé</button></p></section>;
}

'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Boite, Vide } from '@/composants/base';
import { texteErreur, useOutil } from '@/composants/outil';
import { majuscule } from '@/lib/messages';
import { sb } from '@/lib/supabase';
import { MOTIFS, NIVEAUX_FR, NIVEAUX_NUM, type Decision, type Evaluation } from '@/lib/types';

const COLONNES: [Decision, string][] = [['a11', 'Groupe A1.1'], ['a1', 'Groupe A1'], ['attente', "Liste d'attente"], ['non_retenu', 'Non retenu']];
const fr = (v: string | null) => NIVEAUX_FR.find(([k]) => k === v)?.[1] ?? '?', num = (v: string | null) => NIVEAUX_NUM.find(([k]) => k === v)?.[1] ?? '?';

export default function Comite() {
  const o = useOutil(), [glisse, setGlisse] = useState<string | null>(null), [refus, setRefus] = useState<string | null>(null), [motif, setMotif] = useState(''), [confirme, setConfirme] = useState(false);
  const cartes = [...o.evaluations.values()].filter((e) => e.presence === 'present' && o.candidats.has(e.candidat_id)).sort((a, b) => o.candidats.get(a.candidat_id)!.nom.localeCompare(o.candidats.get(b.candidat_id)!.nom));
  const dans = (d: Decision | null) => cartes.filter((e) => e.decision === d), places: Partial<Record<Decision, number>> = { a11: o.session.places_a11, a1: o.session.places_a1 };
  const aValider = cartes.filter((e) => e.decision && !e.decision_validee_le).length, trop = COLONNES.some(([d]) => places[d] !== undefined && dans(d).length > places[d]!);
  async function placer(id: string, d: Decision | null, m: string | null = null) {
    if (d === 'non_retenu' && !m) { setMotif(''); setRefus(id); return; }
    const e = o.evaluations.get(id)!;
    if (e.decision === d && !m) return;
    const { data, error } = await sb.rpc('placer', { p_candidat: id, p_version: e.version, p_decision: d, p_motif: m });
    if (error) { o.dire(texteErreur(error.message), { erreur: true }); void o.recharger(); } else { o.setEvaluation(data as Evaluation); setRefus(null); }
  }
  async function valider() {
    const { data, error } = await sb.rpc('valider_comite', { p_session: o.session.id });
    setConfirme(false);
    if (error) return o.dire(texteErreur(error.message), { erreur: true });
    await o.recharger(); o.dire(`${data} décision${data > 1 ? 's' : ''} validée${data > 1 ? 's' : ''}. Messages prêts, rien n'est parti.`);
  }
  const carte = (e: Evaluation) => { const c = o.candidats.get(e.candidat_id)!, fige = !!e.decision_validee_le || !o.gere; return (
    <article key={e.candidat_id} className={fige ? 'carte-comite figee' : 'carte-comite'} draggable={!fige} onDragStart={(x) => { setGlisse(e.candidat_id); x.dataTransfer.effectAllowed = 'move'; x.dataTransfer.setData('text/plain', ''); }} onDragEnd={() => setGlisse(null)}>
      <h3>{majuscule(c.prenom)} {majuscule(c.nom)}</h3>
      <p>Oral {fr(e.fr_po)} / {fr(e.fr_co)}<br />Écrit {fr(e.fr_pe)} / {fr(e.fr_ce)}</p><p>Smartphone : {num(e.num_smartphone)}<br />Ordinateur : {num(e.num_ordinateur)}</p>
      {e.commentaire && <p className="commentaire">{e.commentaire}</p>}{e.motif_decision && <p><strong>{e.motif_decision}</strong></p>}
      {e.decision_validee_le ? <p className="aide">Validé{e.decision === 'attente' && o.gere && c.etape === 'liste_attente' && <> <button onClick={async () => { const { error } = await sb.rpc('rouvrir_decision', { p_candidat: c.id }); if (error) o.dire(texteErreur(error.message), { erreur: true }); await o.recharger(); }}>Reprendre</button></>}</p>
        : o.gere && <div className="placer">{COLONNES.filter(([d]) => d !== e.decision).map(([d, n]) => <button key={d} aria-label={`Placer ${majuscule(c.prenom)} ${majuscule(c.nom)} : ${n}`} onClick={() => placer(e.candidat_id, d)}>{d === 'attente' ? 'Attente' : n.replace('Groupe ', '')}</button>)}</div>}
    </article>); };
  const zone = (d: Decision | null) => ({ onDragOver: (x: React.DragEvent) => { if (glisse) x.preventDefault(); }, onDrop: (x: React.DragEvent) => { x.preventDefault(); if (glisse) void placer(glisse, d); setGlisse(null); } });
  if (!cartes.length) return <main id="contenu"><h1>Comité</h1><Vide>Les personnes évaluées apparaîtront ici.</Vide></main>;
  return (
    <main id="contenu" className="comite">
      <div className="titre"><h1>Comité de sélection</h1>{o.gere && (confirme ? <span className="rangee">Valider {aValider} décision{aValider > 1 ? 's' : ''} ?<button onClick={() => setConfirme(false)}>Non</button><button className="principal" onClick={valider}>Oui, valider</button></span> : <button className="principal" disabled={!aValider || trop} onClick={() => setConfirme(true)}>Valider les décisions</button>)}</div>
      {trop && <p className="alerte" role="alert">Un groupe dépasse le nombre de places.</p>}
      {cartes.some((e) => e.decision_validee_le) && o.gere && <Link href="/resultats" className="bandeau bleu">Les messages sont prêts. <u>Annoncer les résultats</u></Link>}
      {dans(null).length > 0 && <section className="a-placer" {...zone(null)}><h2>À placer <b>{dans(null).length}</b></h2><div>{dans(null).map(carte)}</div></section>}
      <div className="colonnes">{COLONNES.map(([d, n]) => { const l = dans(d), max = places[d]; return <section key={d} data-colonne={d} className={glisse ? 'colonne cible' : 'colonne'} {...zone(d)}><h2>{n} <b className={max !== undefined && l.length > max ? 'trop' : ''}>{l.length}{max !== undefined && ` / ${max}`}</b></h2>{l.map(carte)}</section>; })}</div>
      {refus && <Boite titre="Motif du refus" fermer={() => setRefus(null)}><p>Le motif reste dans l&apos;équipe. Il n&apos;apparaît dans aucun message.</p><label>Motif<select value={motif} onChange={(e) => setMotif(e.target.value)}><option value="">Choisir un motif</option>{MOTIFS.map((m) => <option key={m}>{m}</option>)}</select></label><footer><button onClick={() => setRefus(null)}>Annuler</button><button className="principal" disabled={!motif} onClick={() => placer(refus, 'non_retenu', motif)}>Non retenu</button></footer></Boite>}
    </main>);
}

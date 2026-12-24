'use client';
import { useEffect, useState } from 'react';
import { Vide } from '@/composants/base';
import { texteErreur, useOutil } from '@/composants/outil';
import { dateLongue, heure, jourParis } from '@/lib/dates';
import { majuscule, nomPrescripteur } from '@/lib/messages';
import { sb } from '@/lib/supabase';
import { afficherTelephone } from '@/lib/telephone';
import { LIBELLE_ETAPE, NIVEAUX_FR, NIVEAUX_NUM, type Candidat, type Evaluation } from '@/lib/types';

const VIDE: Omit<Evaluation, 'candidat_id'> = { presence: null, fr_po: null, fr_co: null, fr_pe: null, fr_ce: null, num_smartphone: null, num_ordinateur: null, commentaire: '', decision: null, motif_decision: null, decision_validee_le: null, version: 1 };
const FR = [['fr_po', 'Production orale'], ['fr_co', 'Compréhension orale'], ['fr_pe', 'Production écrite'], ['fr_ce', 'Compréhension écrite']] as const;
const NUM = [['num_smartphone', 'Smartphone'], ['num_ordinateur', 'Ordinateur']] as const;

export default function Evaluations() {
  const o = useOutil(), jours = [...new Set(o.creneaux.map((k) => jourParis(k.debut)))], auj = jourParis(o.maintenant);
  const [choix, setChoix] = useState<string | null>(null);
  const dansJour = (j: string) => o.creneaux.filter((k) => jourParis(k.debut) === j).flatMap((k) => [...o.candidats.values()].filter((c) => c.creneau_id === k.id));
  const jour = choix ?? jours.find((j) => j >= auj) ?? jours.at(-1);
  if (!jour) return <main id="contenu"><Vide>Aucun créneau d&apos;évaluation. Tarik peut en ajouter dans les réglages.</Vide></main>;
  const duJour = o.creneaux.filter((k) => jourParis(k.debut) === jour);
  return (
    <main id="contenu" className="evaluations">
      <div className="titre"><h1>Évaluations</h1><button onClick={() => print()} disabled={!dansJour(jour).length}>Imprimer la feuille du jour</button></div>
      <nav className="jours" aria-label="Jours">{jours.map((j) => { const ks = o.creneaux.filter((k) => jourParis(k.debut) === j), n = dansJour(j).length; return <button key={j} aria-pressed={j === jour} onClick={() => setChoix(j)}><strong>{dateLongue(j)}</strong><small>{n} / {ks.reduce((a, k) => a + k.places, 0)} places prises</small></button>; })}</nav>
      {duJour.map((k) => { const l = [...o.candidats.values()].filter((c) => c.creneau_id === k.id).sort((a, b) => a.nom.localeCompare(b.nom)); return (
        <section key={k.id}><h2>{dateLongue(k.debut)} à {heure(k.debut)} <small>{l.length} personne{l.length > 1 ? 's' : ''}, {Math.max(0, k.places - l.length)} place{k.places - l.length > 1 ? 's' : ''} libre{k.places - l.length > 1 ? 's' : ''}</small></h2>
          {l.length ? l.map((c) => <Saisie key={c.id} c={c} />) : <Vide>Personne pour ce créneau.</Vide>}</section>); })}
      <Feuille jour={jour} />
    </main>);
}

function Saisie({ c }: { c: Candidat }) {
  const o = useOutil(), recue = o.evaluations.get(c.id) ?? { ...VIDE, candidat_id: c.id };
  const [commentaire, setCommentaire] = useState(recue.commentaire), [occupe, setOccupe] = useState(false);
  useEffect(() => setCommentaire(recue.commentaire), [recue.commentaire]);
  const fige = !!recue.decision_validee_le, nom = `${majuscule(c.prenom)} ${majuscule(c.nom)}`;
  async function noter(x: Partial<Evaluation>) {
    if (occupe) return;
    setOccupe(true);
    const n = { ...recue, commentaire, ...x };
    const { data, error } = await sb.rpc('enregistrer_evaluation', { p_candidat: c.id, p_version: recue.version, p_cle: crypto.randomUUID(),
      p: { presence: n.presence, fr_po: n.fr_po, fr_co: n.fr_co, fr_pe: n.fr_pe, fr_ce: n.fr_ce, num_smartphone: n.num_smartphone, num_ordinateur: n.num_ordinateur, commentaire: n.commentaire } });
    if (error) { o.dire(texteErreur(error.message), { erreur: true }); await o.recharger(); } else { o.setEvaluation(data as Evaluation); if (x.presence !== undefined) await o.recharger(); }
    setOccupe(false);
  }
  return (
    <article className="saisie" aria-label={nom}>
      <div className="saisie-tete"><h3>{nom} <small>{LIBELLE_ETAPE[c.etape]}</small></h3>
        <div className="segments" role="group" aria-label="Présence"><button aria-pressed={recue.presence === 'present'} disabled={fige || occupe} onClick={() => noter({ presence: 'present' })}>Présent</button><button aria-pressed={recue.presence === 'absent'} disabled={fige || occupe} onClick={() => noter({ presence: 'absent' })}>Absent</button></div>
        <label className="case"><input type="checkbox" checked={c.verifie} disabled={!o.gere} onChange={(e) => o.agir(c.id, 'verifie', { valeur: e.target.checked })} /> Informations vérifiées</label></div>
      {recue.presence === 'present' && <div className="niveaux">
        {FR.map(([k, t]) => <label key={k}>{t}<select disabled={fige || occupe} value={recue[k] ?? ''} onChange={(e) => noter({ [k]: e.target.value || null })}><option value="">À noter</option>{NIVEAUX_FR.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>)}
        {NUM.map(([k, t]) => <label key={k}>{t}<select disabled={fige || occupe} value={recue[k] ?? ''} onChange={(e) => noter({ [k]: e.target.value || null })}><option value="">À noter</option>{NIVEAUX_NUM.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>)}
        <label className="toute">Commentaire<textarea rows={2} maxLength={1000} disabled={fige} value={commentaire} placeholder="Court. Pas d'information de santé ni de titre de séjour." onChange={(e) => setCommentaire(e.target.value)} onBlur={() => { if (commentaire !== recue.commentaire) void noter({}); }} /></label></div>}
    </article>);
}

function Feuille({ jour }: { jour: string }) {
  const o = useOutil();
  return <div className="feuille" aria-hidden="true"><h1>Triptik, accueil du {dateLongue(jour)}</h1><p>{o.session.nom} · {o.session.adresse}</p>
    {o.creneaux.filter((k) => jourParis(k.debut) === jour).map((k) => <table key={k.id}><caption>{heure(k.debut)}</caption><thead><tr><th>Nom</th><th>Prénom</th>{o.gere && <><th>Téléphone</th><th>Prescripteur</th></>}<th>Présent</th><th>Informations vérifiées</th><th>Remarque</th></tr></thead>
      <tbody>{[...o.candidats.values()].filter((c) => c.creneau_id === k.id).sort((a, b) => a.nom.localeCompare(b.nom)).map((c) => <tr key={c.id}><td>{majuscule(c.nom)}</td><td>{majuscule(c.prenom)}</td>{o.gere && <><td>{afficherTelephone(c.telephone)}</td><td>{nomPrescripteur(o.prescripteurs.get(c.prescripteur_id ?? ''))}</td></>}<td>☐</td><td>☐</td><td /></tr>)}</tbody></table>)}</div>;
}

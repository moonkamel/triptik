'use client';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Icone, Vide } from '@/composants/base';
import { useOutil } from '@/composants/outil';
import { dateCourte, dateLongue, heure, instantParis, jourParis, plusOuvres } from '@/lib/dates';
import { majuscule, nomPrescripteur, remplir, variables } from '@/lib/messages';
import { afficherTelephone, estMobile } from '@/lib/telephone';
import { MOTIFS, type Reponses } from '@/lib/types';

export default function Page() { return <Suspense><ModeAppel /></Suspense>; }

function ModeAppel() {
  const o = useOutil(), route = useRouter(), demande = useSearchParams().get('c');
  const [passes, setPasses] = useState<string[]>([]), [courant, setCourant] = useState<string | null>(null);
  const file = useMemo(() => [...o.candidats.values()].filter((c) => { const e = o.etats.get(c.id); return e?.du && e.action?.type === 'appel' && e.action.cible === 'candidat' && c.telephone && !o.presents.has(c.id); })
    .sort((a, b) => { const x = o.etats.get(a.id)!, y = o.etats.get(b.id)!; return y.retard - x.retard || Number(x.compteur === 'a_contacter') - Number(y.compteur === 'a_contacter') || (a.inscrit_le ?? a.cree_le).localeCompare(b.inscrit_le ?? b.cree_le) || a.id.localeCompare(b.id); }).map((c) => c.id), [o.candidats, o.etats, o.presents]);
  const attente = file.filter((i) => !passes.includes(i) && i !== courant);
  const suivant = useCallback(() => { setCourant((c) => { if (c) setPasses((p) => [...p, c]); return null; }); route.replace('/appel'); }, [route]);
  useEffect(() => { if (demande && o.candidats.has(demande)) setCourant(demande); }, [demande]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!courant && !demande && attente.length) setCourant(attente[0]); }, [courant, demande, attente]);
  const { suivre } = o;
  useEffect(() => { suivre(courant); return () => suivre(null); }, [courant, suivre]);
  if (!courant || !o.candidats.has(courant)) return <main id="contenu"><Vide>Plus aucun appel à passer pour le moment.</Vide><p className="centre"><button className="principal" onClick={() => route.push('/')}>Retour au tableau de bord</button></p></main>;
  return <FicheAppel key={courant} id={courant} reste={attente.length} suivant={suivant} />;
}

function FicheAppel({ id, reste, suivant }: { id: string; reste: number; suivant: () => void }) {
  const o = useOutil(), route = useRouter(), c = o.candidats.get(id)!, p = o.prescripteurs.get(c.prescripteur_id ?? '');
  const [rep, setRep] = useState<Reponses>(c.reponses), [note, setNote] = useState(c.note), [volet, setVolet] = useState<'' | 'disponible' | 'rappel' | 'sortie'>(''), [date, setDate] = useState(''), [motif, setMotif] = useState(''), [occupe, setOccupe] = useState(false);
  const auj = jourParis(o.maintenant), futurs = o.creneaux.filter((k) => new Date(k.debut) > o.maintenant), libre = futurs.find((k) => o.restantes(k) > 0);
  const prochain = o.creneaux.find((k) => k.id === c.creneau_id) ?? libre;
  const script = remplir(o.modeles.find((m) => m.cle === 'script_appel')?.corps ?? '', variables(o.session, c, prochain, p));
  const fin = useCallback(async (resultat: string, x: object = {}) => {
    if (occupe) return false;
    setOccupe(true);
    const ok = await o.agir(id, 'appel', { resultat, reponses: rep, note, ...x });
    setOccupe(false);
    return ok;
  }, [o, id, rep, note, occupe]);
  const neRepondPas = async () => { if (!(await fin('ne_repond_pas'))) return; if ((estMobile(c.telephone) || c.email) && ['a_appeler', 'a_rappeler', 'attente_prescripteur'].includes(c.etape)) o.ecrire({ candidats: [id], cible: 'candidat', modele: 'sms_apres_appel', apres: suivant }); else suivant(); };
  const voirPresc = async () => { if (!(await fin('prescripteur'))) return; if (p && (p.email || estMobile(p.telephone))) o.ecrire({ candidats: [id], cible: 'prescripteur', canal: p.email ? 'mail' : 'sms', modele: 'prescripteur_question', apres: suivant }); else suivant(); };
  const choisir = async (creneau_id: string) => { if (await fin('disponible', { creneau_id })) { if (estMobile(c.telephone) || c.email) o.ecrire({ candidats: [id], cible: 'candidat', modele: 'convocation', apres: suivant }); else suivant(); } };
  const rappeler = async (rappel_le: string) => { if (await fin('a_rappeler', { rappel_le })) suivant(); };
  const QUESTIONS: [keyof Reponses, string][] = [['cherche', 'Cherche des cours de français et de numérique'], ['horaires', 'Disponible lundi, mardi et jeudi de 9h30 à 17h'], ['session', `Disponible du ${dateLongue(o.session.date_debut)} au ${dateLongue(o.session.date_fin)}`], ['garde', "Besoin d'une garde d'enfants"]];
  const actif = o.etats.get(id)?.compteur;
  return (
    <main id="contenu" className="appel">
      <header><button onClick={() => route.push('/')}>Quitter les appels</button><span>{reste ? `Encore ${reste} appel${reste > 1 ? 's' : ''} après` : 'Dernier appel'}</span><button onClick={suivant}>Passer</button></header>
      <div className="appel-grille">
        <section>
          <h1>{majuscule(c.prenom)} {majuscule(c.nom)}</h1>
          {c.telephone ? <a className="numero" href={`tel:${c.telephone}`}><Icone nom="appel" taille={30} />{afficherTelephone(c.telephone)}</a> : <p className="alerte">Aucun numéro connu.</p>}
          <p>{p ? <>Orienté(e) par <strong>{nomPrescripteur(p)}</strong>, {p.structure}</> : 'Prescripteur non renseigné'}{c.ville && ` · habite ${majuscule(c.ville)}`}</p>
          {o.presents.has(id) && <p className="alerte">{o.presents.get(id)} est aussi sur cette fiche.</p>}
          <blockquote aria-label="Script d'appel">{script.texte}</blockquote>
          {script.manque.length > 0 && <p className="aide">Manque dans le script : {script.manque.join(', ')}.</p>}
        </section>
        <section>
          <fieldset className="reponses"><legend>Réponses</legend>{QUESTIONS.map(([k, t]) => <label key={k} className="case"><input type="checkbox" checked={!!rep[k]} onChange={(e) => setRep({ ...rep, [k]: e.target.checked })} /> {t}</label>)}</fieldset>
          <label>Note<textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <p className="aide">Pas d&apos;information de santé ni de titre de séjour ici.</p>
          {!actif ? <p className="alerte">Cette personne n&apos;est plus à appeler.</p> : volet === 'disponible' ? <div className="volet"><h2>Quel rendez-vous ?</h2><div className="creneaux">{futurs.map((k) => { const n = o.restantes(k); return <button key={k.id} disabled={n === 0 || occupe} onClick={() => choisir(k.id)}><strong>{dateCourte(k.debut)}, {heure(k.debut)}</strong><small>{n ? `${n} place${n > 1 ? 's' : ''}` : 'Complet'}</small></button>; })}</div>{!futurs.length && <p>Aucun créneau à venir. Tarik peut en ajouter dans les réglages.</p>}<button className="discret" onClick={() => setVolet('')}>Retour</button></div>
            : volet === 'rappel' ? <div className="volet"><h2>Quand rappeler ?</h2><div className="rangee"><button disabled={occupe} onClick={() => rappeler(instantParis(auj, '18:00'))}>Ce soir</button><button disabled={occupe} onClick={() => rappeler(instantParis(plusOuvres(auj, 1), '09:00'))}>Demain</button><button disabled={occupe} onClick={() => rappeler(instantParis(plusOuvres(auj, 3), '09:00'))}>Dans 3 jours</button></div><div className="rangee"><label>Autre date <input type="date" min={auj} value={date} onChange={(e) => setDate(e.target.value)} /></label><button disabled={!date || date < auj || occupe} onClick={() => rappeler(instantParis(date, '09:00'))}>Valider</button></div><button className="discret" onClick={() => setVolet('')}>Retour</button></div>
            : volet === 'sortie' ? <div className="volet"><h2>Pour quelle raison ?</h2><div className="rangee">{['Candidat plus intéressé', 'Indisponible', 'Problème disponibilité y compris enfants', 'Report'].map((m) => <button key={m} disabled={occupe} onClick={async () => { if (await fin('pas_interesse', { motif: m })) suivant(); }}>{m}</button>)}</div><div className="rangee"><label>Autre motif <select value={motif} onChange={(e) => setMotif(e.target.value)}><option value="">Choisir</option>{MOTIFS.map((m) => <option key={m}>{m}</option>)}</select></label><button disabled={!motif || occupe} onClick={async () => { if (await fin('pas_interesse', { motif })) suivant(); }}>Valider</button></div><button className="discret" onClick={() => setVolet('')}>Retour</button></div>
            : <div className="resultats" role="group" aria-label="Résultat de l'appel">
                {c.etape === 'convoque' && c.creneau_id && <button className="vert large" disabled={occupe} onClick={async () => { if (await fin('confirme')) suivant(); }}>Rendez-vous confirmé</button>}
                <button className="vert" onClick={() => setVolet('disponible')}>{c.creneau_id ? 'Changer de rendez-vous' : 'Disponible'}</button><button className="bleu" onClick={() => setVolet('rappel')}>À rappeler</button><button className="orange" disabled={occupe} onClick={neRepondPas}>Ne répond pas</button><button className="gris" onClick={() => setVolet('sortie')}>Pas intéressé ou indisponible</button><button className="gris" disabled={occupe} onClick={voirPresc}>Voir avec le prescripteur</button></div>}
        </section>
      </div>
    </main>);
}

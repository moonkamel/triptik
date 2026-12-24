'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { dateCourte, dateLongue, heure, instantParis, jourParis } from '@/lib/dates';
import { majuscule, nomPrescripteur } from '@/lib/messages';
import { sb } from '@/lib/supabase';
import { afficherTelephone, estMobile, normaliserTelephone } from '@/lib/telephone';
import { LIBELLE_ETAPE, MOTIFS, type Contact, type LigneJournal } from '@/lib/types';
import { Boite, Etiquette, Icone } from './base';
import { texteErreur, useOutil } from './outil';

export const RESULTATS: Record<string, string> = { disponible: 'Disponible', confirme: 'Rendez-vous confirmé', a_rappeler: 'À rappeler', ne_repond_pas: 'Pas de réponse', pas_interesse: 'Pas intéressé', prescripteur: 'Voir le prescripteur', a_repondu: 'A répondu', annonce: 'Résultat annoncé', oui: 'A répondu OUI', non: 'A répondu NON', autre: 'A répondu', absent: 'Absent(e)' };

export function Fiche({ id, fermer }: { id: string; fermer: () => void }) {
  const o = useOutil(), route = useRouter(), c = o.candidats.get(id)!;
  const [journal, setJournal] = useState<LigneJournal[]>([]), [edition, setEdition] = useState(false), [tel, setTel] = useState(afficherTelephone(c.telephone)), [mail, setMail] = useState(c.email);
  const [efface, setEfface] = useState(false), [bloquer, setBloquer] = useState(false), [motif, setMotif] = useState('Candidat plus intéressé'), [note, setNote] = useState(c.note);
  const p = o.prescripteurs.get(c.prescripteur_id ?? ''), r = o.prescripteurs.get(c.referent_id ?? ''), cr = o.creneaux.find((x) => x.id === c.creneau_id);
  const contacts = new Map<number, Contact>(o.contactsDe(id).filter((k) => k.journal_id).map((k) => [k.journal_id!, k]));
  const orphelins = o.contactsDe(id).filter((k) => !k.journal_id);
  useEffect(() => { let ok = true; void sb.from('journal').select('id, candidat_id, par, quand, action, detail, annulable, annule_le').eq('candidat_id', id).order('id', { ascending: false }).then(({ data }) => { if (ok && data) setJournal(data as LigneJournal[]); }); return () => { ok = false; }; }, [id, c.version]);
  const qui = (x: string | null) => o.profils.find((y) => y.id === x)?.prenom ?? '';
  const dernier = journal.find((l) => l.annulable && !l.annule_le)?.id;
  const evenements = [...journal.map((l) => ({ cle: 'j' + l.id, quand: l.quand, l, k: contacts.get(l.id) })), ...orphelins.map((k) => ({ cle: k.id, quand: k.quand, l: null, k }))].sort((a, b) => b.quand.localeCompare(a.quand));
  const actif = ['a_appeler', 'a_rappeler', 'attente_prescripteur', 'convoque', 'convocation_confirmee'].includes(c.etape);

  async function corriger() {
    const t = normaliserTelephone(tel);
    if (t === null) return o.dire(texteErreur('TELEPHONE_INVALIDE'), { erreur: true });
    if (await o.agir(id, 'coordonnees', { telephone: t, email: mail.trim() })) setEdition(false);
  }
  return (
    <Boite titre={`${majuscule(c.prenom)} ${majuscule(c.nom)}`} fermer={fermer} large>
      <div className="fiche">
        <div>
          <p className="rangee"><Etiquette ton={['sorti', 'a_appeler', 'a_rappeler'].includes(c.etape) ? 'gris' : c.etape === 'convocation_confirmee' || c.etape === 'integre' ? 'vert' : 'bleu'}>{LIBELLE_ETAPE[c.etape]}</Etiquette>
            {c.motif_sortie && <span>{c.motif_sortie}</span>}{c.ne_plus_contacter && <Etiquette ton="rouge" icone="non">Ne plus contacter</Etiquette>}
            {c.dossier_a_verifier && !c.verifie && <Etiquette ton="orange" icone="alerte">Dossier à vérifier</Etiquette>}</p>
          <dl>
            <dt>Téléphone</dt><dd>{edition ? <input value={tel} onChange={(e) => setTel(e.target.value)} aria-label="Téléphone" /> : c.telephone ? <a href={`tel:${c.telephone}`}>{afficherTelephone(c.telephone)}</a> : 'Non renseigné'}</dd>
            <dt>Mail</dt><dd>{edition ? <input type="email" value={mail} onChange={(e) => setMail(e.target.value)} aria-label="Mail" /> : c.email || 'Non renseigné'}</dd>
            <dt>Ville</dt><dd>{majuscule(c.ville) || 'Non renseignée'}</dd>
            <dt>Prescripteur</dt><dd>{p ? `${nomPrescripteur(p)}, ${p.structure}` : 'Non renseigné'}</dd>
            {r && r.id !== p?.id && <><dt>Référent</dt><dd>{nomPrescripteur(r)} {afficherTelephone(r.telephone)}</dd></>}
            <dt>Évaluation</dt><dd>{cr ? `${dateLongue(cr.debut)} à ${heure(cr.debut)}` : 'Pas de date'}</dd>
            <dt>Rappel</dt><dd><input type="date" aria-label="Date de rappel" min={jourParis(o.maintenant)} value={c.rappel_le ? jourParis(c.rappel_le) : ''} disabled={!actif} onChange={(e) => { if (!e.target.value || e.target.value >= '2020') void o.agir(id, 'rappel', { rappel_le: e.target.value ? instantParis(e.target.value, '09:00') : null }); }} /></dd>
            <dt>En charge</dt><dd><select aria-label="Personne en charge" value={c.responsable_id ?? ''} onChange={(e) => o.agir(id, 'responsable', { id: e.target.value || null })}><option value="">Personne</option>{o.profils.filter((x) => x.actif && x.role !== 'formateur').map((x) => <option key={x.id} value={x.id}>{x.prenom}</option>)}</select></dd>
          </dl>
          {edition ? <div className="rangee"><button className="principal" onClick={corriger}>Enregistrer</button><button onClick={() => setEdition(false)}>Annuler</button></div> : <button onClick={() => setEdition(true)}>Corriger les coordonnées</button>}
          <label>Note<textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note !== c.note) void o.agir(id, 'note', { note }); }} /></label>
          <p className="aide">Pas d&apos;information de santé ni de titre de séjour ici.</p>
          <label className="case"><input type="checkbox" checked={c.verifie} onChange={(e) => o.agir(id, 'verifie', { valeur: e.target.checked })} /> Vérifié dans Salesforce</label>
        </div>
        <div>
          <div className="rangee">
            {actif && <button className="principal" onClick={() => { fermer(); route.push(`/appel?c=${id}`); }}><Icone nom="appel" /> Appeler</button>}
            <button disabled={c.ne_plus_contacter || (!estMobile(c.telephone) && !c.email)} onClick={() => o.ecrire({ candidats: [id], cible: 'candidat', modele: c.etape === 'convoque' ? 'convocation' : 'relance' })}><Icone nom="sms" /> Écrire</button>
            <button disabled={c.ne_plus_contacter || !p} onClick={() => o.ecrire({ candidats: [id], cible: 'prescripteur', modele: 'prescripteur_question' })}><Icone nom="mail" /> Prescripteur</button>
            {actif && <button onClick={() => o.sortir(id)}>Sortir</button>}
            {c.etape === 'sorti' && !c.ne_plus_contacter && !o.evaluations.get(id)?.decision_validee_le && <button onClick={() => o.agir(id, 'etape', { etape: 'a_rappeler' })}>Reprendre</button>}
          </div>
          {c.etape !== 'sorti' && <fieldset><legend>Réponse reçue</legend>
            <div className="rangee"><span>Candidat :</span>{(['oui', 'non', 'autre'] as const).map((x) => <button key={x} onClick={() => o.agir(id, 'reponse', { de: 'candidat', contenu: x, canal: 'sms' })}>{x === 'oui' ? 'Oui' : x === 'non' ? 'Non' : 'Autre'}</button>)}
              {p && <button onClick={() => o.agir(id, 'reponse', { de: 'prescripteur', contenu: 'autre', canal: 'mail' })}>Le prescripteur a répondu</button>}</div></fieldset>}
          <h3>Historique</h3>
          <ol className="historique">{evenements.map(({ cle, quand, l, k }) => (
            <li key={cle} className={l?.annule_le || k?.annule_le ? 'annule' : ''}>
              <Icone nom={k ? (k.sens === 'entrant' ? 'retour' : k.canal) : 'attente'} />
              <div><strong>{l?.action ?? 'Réponse reçue'}</strong>{(l?.detail || k?.resultat) && ` : ${l?.detail || RESULTATS[k!.resultat!]}`}{k?.statut_envoi === 'echec' && ' (pas arrivé)'}{l?.annule_le && ' (annulé)'}
                {k?.note && <p>{k.note}</p>}{k?.texte && <details><summary>Lire le message</summary><p className="texte-message">{k.texte}</p></details>}
                <small>{dateCourte(quand)} à {heure(quand)}{l?.par ? ` · ${qui(l.par)}` : ''}</small></div>
              {l && l.id === dernier && <button onClick={() => o.annuler(l.id)}>Annuler</button>}
            </li>))}</ol>
        </div>
      </div>
      <footer className="zone-sensible">
        {!c.ne_plus_contacter ? (bloquer
          ? <><label>Motif de sortie<select value={motif} onChange={(e) => setMotif(e.target.value)}>{MOTIFS.map((m) => <option key={m}>{m}</option>)}</select></label><button className="danger" onClick={async () => { if (await o.agir(id, 'ne_plus_contacter', { valeur: true, motif })) fermer(); }}>Bloquer tous les messages</button></>
          : <button onClick={() => setBloquer(true)}>Ne plus contacter</button>)
          : <button onClick={() => o.agir(id, 'ne_plus_contacter', { valeur: false })}>Autoriser de nouveau les messages</button>}
        {efface ? <><span>Effacer définitivement cette personne ?</span><button onClick={() => setEfface(false)}>Non</button><button className="danger" onClick={async () => { const { error } = await sb.rpc('supprimer_personne', { p_candidat: id }); if (error) o.dire(texteErreur(error.message), { erreur: true }); else { fermer(); await o.recharger(); o.dire('Personne effacée'); } }}>Oui, effacer</button></>
          : <button onClick={() => setEfface(true)}>Effacer à sa demande</button>}
      </footer>
    </Boite>
  );
}

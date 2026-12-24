'use client';
import { useState } from 'react';
import { Copier, Vide } from '@/composants/base';
import { texteErreur, useOutil } from '@/composants/outil';
import { telecharger, versCsv } from '@/lib/csv';
import { dateChiffres, dateCourte, jourParis } from '@/lib/dates';
import { majuscule } from '@/lib/messages';
import { sb } from '@/lib/supabase';

export default function Salesforce() {
  const o = useOutil(), [faites, setFaites] = useState(false);
  const toutes = [...o.salesforce.values()].sort((a, b) => a.cree_le.localeCompare(b.cree_le)), l = toutes.filter((x) => !!x.fait_le === faites);
  const nom = (id: string) => { const c = o.candidats.get(id); return c ? `${majuscule(c.prenom)} ${majuscule(c.nom)}` : ''; };
  const valeurs = (x: (typeof l)[number]) => [nom(x.candidat_id), o.session.nom, x.date_evaluation ? dateChiffres(x.date_evaluation) : '', x.statut_piste, x.reponse];
  const cocher = async (ids: string[], fait: boolean) => { const { error } = await sb.rpc('cocher_salesforce', { p_ids: ids, p_fait: fait }); if (error) o.dire(texteErreur(error.message), { erreur: true }); else await o.recharger(); };
  return (
    <main id="contenu"><div className="titre"><h1>À reporter dans Salesforce</h1>
      <div className="segments"><button aria-pressed={!faites} onClick={() => setFaites(false)}>À reporter ({toutes.filter((x) => !x.fait_le).length})</button><button aria-pressed={faites} onClick={() => setFaites(true)}>Reportées ({toutes.filter((x) => x.fait_le).length})</button></div>
      <button disabled={!l.length} onClick={() => telecharger(`salesforce-${jourParis(o.maintenant)}.csv`, versCsv(['Candidat', 'Session', "Date d'évaluation", 'Statut de la piste', 'Réponse ou décision', 'Noté le'], l.map((x) => [...valeurs(x), dateChiffres(x.cree_le)])))}>Exporter en CSV</button></div>
      <p className="aide">Cliquez sur une valeur pour la copier.</p>
      <div className="cadre-table"><table><thead><tr><th>Fait</th><th>Candidat</th><th>Session</th><th>Date d&apos;évaluation</th><th>Statut de la piste</th><th>Réponse ou décision</th><th>Noté le</th></tr></thead>
        <tbody>{l.map((x) => <tr key={x.id}><td><input type="checkbox" checked={!!x.fait_le} aria-label={`Reporté pour ${nom(x.candidat_id)}`} onChange={() => cocher([x.id], !x.fait_le)} /></td>{valeurs(x).map((v, i) => <td key={i}>{v && <Copier className="lien" texte={v}>{v}</Copier>}</td>)}<td>{dateCourte(x.cree_le)}</td></tr>)}</tbody></table>{!l.length && <Vide>{faites ? 'Rien pour le moment.' : 'Tout est à jour dans Salesforce.'}</Vide>}</div>
    </main>);
}

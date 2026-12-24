'use client';
import { useState } from 'react';
import { Etiquette, Icone, Vide } from '@/composants/base';
import { Groupe } from '@/composants/groupe';
import { useOutil } from '@/composants/outil';
import { dateCourte, ilYa } from '@/lib/dates';
import { majuscule, nomPrescripteur } from '@/lib/messages';
import { afficherTelephone, estMobile } from '@/lib/telephone';

export default function Prescripteurs() {
  const o = useOutil(), [groupe, setGroupe] = useState<string[] | null>(null), [q, setQ] = useState('');
  const lignes = [...o.prescripteurs.values()].map((p) => {
    const orientes = [...o.candidats.values()].filter((c) => c.prescripteur_id === p.id), actifs = orientes.filter((c) => o.etats.get(c.id)?.compteur);
    const concernes = actifs.filter((c) => o.etats.get(c.id)!.action?.cible === 'prescripteur'), dus = concernes.filter((c) => o.etats.get(c.id)!.du);
    const contacts = [...o.contacts.values()].filter((k) => k.prescripteur_id === p.id && !k.annule_le).sort((a, b) => b.quand.localeCompare(a.quand));
    const prochaine = concernes.map((c) => o.etats.get(c.id)!.echeance).filter(Boolean).sort()[0] ?? null;
    return { p, orientes, actifs, dus, dernier: contacts[0], prochaine, referent: !orientes.length };
  }).filter((l) => (l.p.structure + ' ' + nomPrescripteur(l.p)).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.dus.length - a.dus.length || a.p.structure.localeCompare(b.p.structure));
  const ouvrir = (ids: string[], canal: 'sms' | 'mail') => ids.length > 1 && canal === 'mail' ? setGroupe(ids)
    : o.ecrire({ candidats: [ids[0]], cible: 'prescripteur', canal, modele: o.etats.get(ids[0])?.action?.cible === 'prescripteur' && o.etats.get(ids[0])!.action!.modele || 'prescripteur_question' });
  return (
    <main id="contenu"><div className="titre"><h1>Prescripteurs</h1><input type="search" aria-label="Rechercher un prescripteur" placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="cadre-table"><table><thead><tr><th>Correspondant</th><th>Structure</th><th>Orientés</th><th>En attente</th><th>Dernier contact</th><th>Prochaine relance</th><th>Écrire</th></tr></thead>
        <tbody>{lignes.map(({ p, orientes, actifs, dus, dernier, prochaine, referent }) => { const cible = (dus.length ? dus : actifs.length ? actifs : orientes).filter((c) => !c.ne_plus_contacter).map((c) => c.id); return (
          <tr key={p.id}><td><strong>{nomPrescripteur(p)}</strong><small>{[afficherTelephone(p.telephone), p.email].filter(Boolean).join(' · ')}</small></td><td>{p.structure || 'Non précisée'}{referent && <small>Référent</small>}</td>
            <td>{orientes.length}</td><td>{actifs.length ? <details><summary>{actifs.length}</summary>{actifs.map((c) => <button key={c.id} className="lien" onClick={() => o.ouvrirFiche(c.id)}>{majuscule(c.prenom)} {majuscule(c.nom)}</button>)}</details> : 0}</td>
            <td>{dernier ? `${dernier.sens === 'entrant' ? 'Réponse' : dernier.canal === 'mail' ? 'Mail' : dernier.canal === 'sms' ? 'SMS' : 'Appel'}, ${ilYa(dernier.quand, o.maintenant)}` : 'Aucun'}</td>
            <td>{dus.length ? <Etiquette ton="orange" icone="alerte">À relancer pour {dus.length}</Etiquette> : prochaine ? <Etiquette ton="bleu" icone="attente">{dateCourte(prochaine)}</Etiquette> : 'Rien à faire'}</td>
            <td><div className="rangee"><button disabled={!p.email || !cible.length} onClick={() => ouvrir(cible, 'mail')}><Icone nom="mail" /> Mail</button><button disabled={!estMobile(p.telephone) || !cible.length} onClick={() => ouvrir(cible, 'sms')}><Icone nom="sms" /> SMS</button></div></td></tr>); })}</tbody></table>
        {!lignes.length && <Vide>Aucun prescripteur.</Vide>}</div>
      {groupe && <Groupe ids={groupe} quoi="prescripteur" fermer={() => setGroupe(null)} />}
    </main>);
}

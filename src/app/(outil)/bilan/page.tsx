'use client';
import { useMemo, useState } from 'react';
import { Vide } from '@/composants/base';
import { BoutonRapport } from '@/composants/rapport';
import { useOutil } from '@/composants/outil';
import { calculerBilan } from '@/lib/bilan';
import { telecharger, versCsv } from '@/lib/csv';

export default function PageBilan() {
  const o = useOutil(), [id, setId] = useState(o.session.id), s = o.sessions.find((x) => x.id === id) ?? o.session;
  const direct = useMemo(() => calculerBilan([...o.candidats.values()], [...o.contacts.values()], [...o.evaluations.values()], [...o.prescripteurs.values()]), [o.candidats, o.contacts, o.evaluations, o.prescripteurs]);
  const b = s.bilan ?? (s.id === o.session.id ? direct : null), max = b?.entonnoir[0]?.nombre || 1;
  const exporter = () => b && telecharger(`bilan-${s.nom.toLowerCase().replace(/\s+/g, '-')}.csv`, versCsv(['Rubrique', 'Élément', 'Nombre', 'Détail'], [
    ...b.entonnoir.map((x) => ['Entonnoir', x.nom, x.nombre, '']), ['Délai', 'Jours ouvrés avant le premier contact', b.delaiPremierContact, ''],
    ...b.canaux.map((x) => ['Canal', x.canal, x.contactes, `${x.repondu} réponses, ${x.taux} %`]), ...b.motifs.map((x) => ['Motif de sortie', x.nom, x.nombre, '']),
    ...b.structures.map((x) => ['Structure', x.structure, x.inscrits, `${x.presents} présents, ${x.integres} intégrés, ${x.sortis} sortis`])]));
  return (
    <main id="contenu" className="bilan"><div className="titre"><h1>Bilan</h1>{o.sessions.length > 1 && <select aria-label="Session" value={id} onChange={(e) => setId(e.target.value)}>{o.sessions.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select>}<button disabled={!b} onClick={exporter}>Exporter en CSV</button>{b && <BoutonRapport key={s.id} principal recrutement={{ nom: s.nom, bilan: b }} />}</div>
      {!b ? <Vide>Le bilan de cette session sera figé au moment de la suppression des données.</Vide> : <>
        <section><h2>De l&apos;inscription à l&apos;intégration</h2><ul className="barres">{b.entonnoir.map((x) => <li key={x.nom}><span>{x.nom}</span><i><u style={{ width: `${(x.nombre / max) * 100}%` }} /></i><b>{x.nombre}</b></li>)}</ul></section>
        <div className="deux-colonnes"><section><h2>Premier contact</h2><p className="grand">{b.delaiPremierContact === null ? 'Pas encore' : `${String(b.delaiPremierContact).replace('.', ',')} jour${b.delaiPremierContact >= 2 ? 's' : ''}`}</p><p>en moyenne après l&apos;import, en jours ouvrés</p>
          <h2>Réponses par canal</h2><table><thead><tr><th>Canal</th><th>Contactés</th><th>Ont répondu</th><th>Taux</th></tr></thead><tbody>{b.canaux.map((x) => <tr key={x.canal}><td>{x.canal}</td><td>{x.contactes}</td><td>{x.repondu}</td><td>{x.taux} %</td></tr>)}</tbody></table></section>
          <section><h2>Motifs de sortie</h2>{b.motifs.length ? <ul className="barres">{b.motifs.map((x) => <li key={x.nom}><span>{x.nom}</span><i><u style={{ width: `${(x.nombre / b.motifs[0].nombre) * 100}%` }} /></i><b>{x.nombre}</b></li>)}</ul> : <p>Aucune sortie.</p>}</section></div>
        <section><h2>Résultats par structure</h2><table><thead><tr><th>Structure</th><th>Inscrits</th><th>Présents</th><th>Intégrés</th><th>Sortis</th></tr></thead><tbody>{b.structures.map((x) => <tr key={x.structure}><td>{x.structure}</td><td>{x.inscrits}</td><td>{x.presents}</td><td>{x.integres}</td><td>{x.sortis}</td></tr>)}</tbody></table></section></>}
    </main>);
}

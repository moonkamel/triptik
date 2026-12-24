'use client';
import { useEffect, useMemo, useState } from 'react';
import { calculerBilan } from '@/lib/bilan';
import { demarche } from '@/lib/social/catalogue';
import type { ChiffresSuivi } from '@/lib/social/rapport';
import { sb } from '@/lib/supabase';
import { Vide } from '../base';
import { useOutil } from '../outil';
import { BoutonRapport } from '../rapport';

export function Chiffres() {
  const o = useOutil(), [b, setB] = useState<ChiffresSuivi | null>(null), [panne, setPanne] = useState(false);
  useEffect(() => { void sb.rpc('suivi_chiffres').then(({ data, error }) => (error ? setPanne(true) : setB(data as ChiffresSuivi))); }, []);
  const bilan = useMemo(() => o.session.bilan ?? calculerBilan([...o.candidats.values()], [...o.contacts.values()], [...o.evaluations.values()], [...o.prescripteurs.values()]), [o.session, o.candidats, o.contacts, o.evaluations, o.prescripteurs]);
  const l = b ? [...b.par_demarche].sort((x, y) => (y.dossiers ?? 0) - (x.dossiers ?? 0)) : [], max = l[0]?.dossiers ?? 1;
  return <main id="contenu" className="suivi"><div className="titre"><h1>Suivi social en chiffres</h1><BoutonRapport principal recrutement={{ nom: o.session.nom, bilan }} /></div>
    {panne && <p role="alert">Impossible de charger les chiffres.</p>}
    {b && <><dl className="grands-chiffres"><div><dd>{b.personnes}</dd><dt>personne{b.personnes > 1 ? 's' : ''} accompagnée{b.personnes > 1 ? 's' : ''}</dt></div><div><dd>{b.demarches.finies}</dd><dt>démarche{b.demarches.finies > 1 ? 's' : ''} terminée{b.demarches.finies > 1 ? 's' : ''}, {b.demarches.en_cours} en cours</dt></div><div><dd>{b.delai_reponse ?? 'Trop tôt'}</dd><dt>{b.delai_reponse === null ? 'pour un délai moyen : il faut 5 réponses' : 'jours en moyenne entre le dépôt et la réponse'}</dt></div></dl>
      <div className="colonnes-journee"><section><h2>Personnes par démarche</h2>{l.length ? <ul className="barres">{l.map((x) => <li key={x.code}><span>{demarche(x.code)?.titre ?? 'Autre démarche'}</span><i>{x.dossiers !== null && <u style={{ width: `${(x.dossiers / max) * 100}%` }} />}</i><b>{x.dossiers ?? 'moins de 5'}</b></li>)}</ul> : <Vide>Aucune démarche.</Vide>}</section>
        <section><h2>Par session</h2><ul className="sessions-suivi">{b.groupes.map((g) => <li key={g.nom} className="carte-session"><div><h3>{g.nom}</h3><p>{g.actifs} suivi{g.actifs > 1 ? 's' : ''} en cours, {g.clos} clos</p></div></li>)}</ul></section></div></>}
    <p className="aide">Les dossiers sont confidentiels : seule la personne chargée du suivi peut les lire. Vous voyez des nombres, sans nom.</p>
  </main>;
}

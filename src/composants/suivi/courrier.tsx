'use client';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { dateChiffres, jourParis } from '@/lib/dates';
import { majuscule } from '@/lib/messages';
import { afficherTelephone } from '@/lib/telephone';
import { aCompleter, composerLettre, type Lettre } from '@/lib/social/lettres';
import type { Dossier } from '@/lib/social/types';
import { Boite, Copier } from '../base';
import { useOutil } from '../outil';
import { nomDe } from './elements';
import { useSuivi } from './etat';

export function Courrier({ lettre, dossier, fermer }: { lettre: Lettre; dossier?: Dossier; fermer: () => void }) {
  const o = useOutil(), s = useSuivi(), [id, setId] = useState(dossier?.id ?? '');
  const composer = (x: string) => { const d = s.dossiers.find((k) => k.id === x), v: Record<string, string> = { signataire: o.moi.prenom, date: dateChiffres(jourParis(o.maintenant)), tel_equipe: o.session.telephone_equipe ? ` au ${afficherTelephone(o.session.telephone_equipe)}` : '' }; if (d) Object.assign(v, { prenom: majuscule(d.prenom), nom: majuscule(d.nom), groupe: s.groupes.find((g) => g.id === d.groupe_id)?.nom }); return composerLettre(lettre, v); };
  const [texte, setTexte] = useState(() => composer(id)), n = aCompleter(texte);
  return <Boite titre={lettre.titre} fermer={fermer} large><p>{lettre.quand}</p>
    {!dossier && <label>Personne<select value={id} onChange={(e) => { setId(e.target.value); setTexte(composer(e.target.value)); }}><option value="">Sans nom</option>{s.dossiers.filter((d) => d.statut === 'actif').map((d) => <option key={d.id} value={d.id}>{nomDe(d)}</option>)}</select></label>}
    <label>Courrier, à relire et compléter<textarea rows={16} value={texte} onChange={(e) => setTexte(e.target.value)} /></label>
    <p role="status">{n ? `${n} partie${n > 1 ? 's' : ''} entre crochets à compléter.` : 'Tout est complété.'} Le courrier n&apos;est pas enregistré.</p>
    <footer><Copier texte={texte}>Copier</Copier><button className="principal" onClick={() => print()}>Imprimer ou enregistrer en PDF</button></footer>
    {createPortal(<article className="papier">{texte}</article>, document.body)}</Boite>;
}

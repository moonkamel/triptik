'use client';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { dateChiffres, jourParis } from '@/lib/dates';
import { lienMail, majuscule } from '@/lib/messages';
import { afficherTelephone } from '@/lib/telephone';
import { aCompleter, composerLettre, type Lettre } from '@/lib/social/lettres';
import type { Dossier } from '@/lib/social/types';
import { Boite, Copier } from '../base';
import { useOutil } from '../outil';
import { nomDe } from './elements';
import { useSuivi } from './etat';

/** Mots de base des lettres : signature, date, téléphone de l'équipe. */
export function useMots() {
  const o = useOutil(), s = useSuivi();
  return (d?: Dossier): Record<string, string> => ({ signataire: o.moi.prenom, date: dateChiffres(jourParis(o.maintenant)), tel_equipe: o.session.telephone_equipe ? ` au ${afficherTelephone(o.session.telephone_equipe)}` : '', ...(d && { prenom: majuscule(d.prenom), nom: majuscule(d.nom), groupe: s.groupes.find((g) => g.id === d.groupe_id)?.nom ?? '' }) });
}
/** « depart » : texte déjà préparé pour une demande. « garder » : le reprendre dans le dossier à imprimer. « objet » : lettre à envoyer par mail. */
export function Courrier({ lettre, dossier, fermer, depart, garder, objet }: { lettre: Lettre; dossier?: Dossier; fermer: () => void; depart?: string; garder?: (t: string) => void; objet?: string }) {
  const s = useSuivi(), mots = useMots(), [id, setId] = useState(dossier?.id ?? ''), [a, setA] = useState('');
  const composer = (x: string) => composerLettre(lettre, mots(s.dossiers.find((k) => k.id === x)));
  const [texte, setTexteSeul] = useState(() => depart ?? composer(id)), setTexte = (t: string) => { setTexteSeul(t); garder?.(t); }, n = aCompleter(texte);
  return <Boite titre={lettre.titre} fermer={fermer} large><p>{lettre.quand}</p>
    {!dossier && <label>Personne<select value={id} onChange={(e) => { setId(e.target.value); setTexte(composer(e.target.value)); }}><option value="">Sans nom</option>{s.dossiers.filter((d) => d.statut === 'actif').map((d) => <option key={d.id} value={d.id}>{nomDe(d)}</option>)}</select></label>}
    <label>Courrier, à relire et compléter<textarea rows={16} value={texte} onChange={(e) => setTexte(e.target.value)} /></label>
    <p role="status">{n ? `${n} partie${n > 1 ? 's' : ''} entre crochets à compléter.` : 'Tout est complété.'} Le courrier n&apos;est pas enregistré.</p>
    {objet && <><label>Adresse mail du service<input type="email" autoComplete="off" value={a} onChange={(e) => setA(e.target.value)} /></label><p className="aide">Votre messagerie s&apos;ouvre avec le texte. Ajoutez les pièces jointes, relisez, puis envoyez.</p></>}
    <footer><Copier texte={texte}>Copier</Copier>{objet ? <a className="bouton principal" href={lienMail(a.trim(), objet, texte)}>Ouvrir dans la messagerie</a> : <button className="principal" onClick={() => print()}>Imprimer ou enregistrer en PDF</button>}</footer>
    {createPortal(<article className="papier">{texte}</article>, document.body)}</Boite>;
}

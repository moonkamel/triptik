'use client';
import { useState } from 'react';
import { dateChiffres, jourParis, plusJours } from '@/lib/dates';
import { DEMARCHES, demarche, THEMES, type Modele, type Theme } from '@/lib/social/catalogue';
import { ETATS_DEMARCHE, ouverte, type Demarche, type Dossier } from '@/lib/social/types';
import { Boite, Etiquette, Icone, type Ton } from '../base';
import { useOutil } from '../outil';
import { Guide, interdit, TexteLibre } from './elements';
import { useSuivi } from './etat';

const TON: Record<Demarche['etat'], Ton> = { a_preparer: 'gris', deposee: 'bleu', bloquee: 'orange', finie: 'vert', abandonnee: 'gris' };
export function CarteDemarche({ x, dossier }: { x: Demarche; dossier: Dossier }) {
  const o = useOutil(), s = useSuivi(), m = demarche(x.code), auj = jourParis(o.maintenant), [ouvert, setOuvert] = useState(false), [guide, setGuide] = useState(false), [note, setNote] = useState(x.note), [sup, setSup] = useState(false), [occupe, setOccupe] = useState(false);
  const maj = async (c: object, dit?: string) => { setOccupe(true); await s.modifier('suivi_demarches', x, c, dit); setOccupe(false); };
  const cocher = (k: string) => maj({ fait: x.fait.includes(k) ? x.fait.filter((y) => y !== k) : [...x.fait, k] }, '');
  const pas = m?.etapes.length ?? 0, fait = x.fait.filter((k) => k[0] === 'e').length, retard = ouverte(x) && !!x.echeance && x.echeance < auj;
  const deposer = () => { const e = m?.reponse ? plusJours(auj, m.reponse.jours) : null; void maj({ etat: 'deposee', deposee_le: auj, echeance: e }, e ? `Déposée. Relance proposée le ${dateChiffres(e)}` : 'Déposée'); };
  const Cases = ({ l, p }: { l: string[]; p: string }) => <ul className="cases">{l.map((t, i) => <li key={t}><label className="case"><input type="checkbox" disabled={occupe} checked={x.fait.includes(p + i)} onChange={() => void cocher(p + i)} />{t}</label></li>)}</ul>;
  return <li className={`demarche ${x.etat}`}>
    <button className="demarche-tete" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}><strong>{x.titre}</strong><Etiquette ton={retard ? 'rouge' : TON[x.etat]}>{retard ? 'En retard' : ETATS_DEMARCHE[x.etat]}</Etiquette><span>{ouverte(x) && x.echeance ? `${x.etat === 'deposee' ? 'Réponse attendue' : 'Échéance'} le ${dateChiffres(x.echeance)}` : x.finie_le ? `Le ${dateChiffres(x.finie_le)}` : ''}</span>{pas > 0 && ouverte(x) && <progress max={pas} value={fait} aria-label={`${fait} étapes sur ${pas}`} />}</button>
    {ouvert && <div className="demarche-corps">
      {ouverte(x) && <div className="rangee">{x.etat !== 'deposee' && <button className="principal" disabled={occupe} onClick={deposer}>Demande déposée</button>}{x.etat !== 'bloquee' && <button disabled={occupe} onClick={() => void maj({ etat: 'bloquee' })}>Bloquée</button>}{x.etat === 'bloquee' && <button disabled={occupe} onClick={() => void maj({ etat: x.deposee_le ? 'deposee' : 'a_preparer' })}>Débloquée</button>}<button disabled={occupe} onClick={() => void maj({ etat: 'finie', finie_le: auj }, 'Démarche terminée')}><Icone nom="ok" /> Terminée</button><button className="discret" disabled={occupe} onClick={() => void maj({ etat: 'abandonnee', finie_le: auj })}>Abandonner</button></div>}
      {!ouverte(x) && <button disabled={occupe} onClick={() => void maj({ etat: x.deposee_le ? 'deposee' : 'a_preparer', finie_le: null })}>Rouvrir</button>}
      {m && <div className="deux-colonnes serre"><section><h4>Étapes</h4><Cases l={m.etapes} p="e" /></section><section><h4>Pièces réunies</h4><Cases l={m.pieces} p="p" /></section></div>}
      <label>Prochaine échéance<input type="date" value={x.echeance ?? ''} disabled={occupe} onChange={(e) => { if (!e.target.value || e.target.value > '2020') void maj({ echeance: e.target.value || null }); }} /></label>
      <TexteLibre nom="Note" valeur={note} changer={setNote} exemple="Référence du dossier, raison du blocage…" />{note !== x.note && <button className="principal" disabled={interdit(note) || occupe} onClick={() => void maj({ note })}>Enregistrer la note</button>}
      <p className="rangee">{m && <button onClick={() => setGuide(true)}><Icone nom="document" /> Guide, formulaires et liens</button>}{sup ? <><span>Supprimer cette démarche ?</span><button onClick={() => setSup(false)}>Non</button><button className="danger" onClick={() => void s.supprimer('suivi_demarches', x.id, 'Démarche supprimée')}>Oui, supprimer</button></> : <button className="discret" onClick={() => setSup(true)}>Supprimer</button>}</p>
    </div>}
    {guide && m && <Boite titre={m.titre} fermer={() => setGuide(false)} large><Guide m={m} dossier={dossier} /></Boite>}</li>;
}
export function NouvelleDemarche({ dossier, fermer }: { dossier: Dossier; fermer: () => void }) {
  const s = useSuivi(), [choix, setChoix] = useState<Modele[]>([]), [id] = useState(() => new Map<string, string>()), [enCours, setEnCours] = useState(false), deja = new Set(s.demarches.filter((x) => x.dossier_id === dossier.id && ouverte(x)).map((x) => x.code));
  const cle = (c: string) => { if (!id.has(c)) id.set(c, crypto.randomUUID()); return id.get(c)!; };
  const valider = async () => { setEnCours(true); const ok = await s.creer('suivi_demarches', choix.map((m) => ({ id: cle(m.code), dossier_id: dossier.id, code: m.code, titre: m.titre })), choix.length > 1 ? `${choix.length} démarches ajoutées` : 'Démarche ajoutée'); setEnCours(false); if (ok) fermer(); };
  return <Boite titre="Ajouter des démarches" fermer={fermer} large><div className="choix-demarches">{(Object.keys(THEMES) as Theme[]).map((t) => <fieldset key={t}><legend>{THEMES[t]}</legend>{DEMARCHES.filter((d) => d.theme === t && !d.guideSeul).map((d) => <label key={d.code} className="case"><input type="checkbox" disabled={deja.has(d.code)} checked={deja.has(d.code) || choix.includes(d)} onChange={() => setChoix(choix.includes(d) ? choix.filter((x) => x !== d) : [...choix, d])} />{d.titre}</label>)}</fieldset>)}</div>
    <p className="aide">Le handicap et l&apos;aide médicale de l&apos;État restent dans les guides : ils ne se rattachent pas à une personne.</p><footer><button onClick={fermer}>Annuler</button><button className="principal" disabled={!choix.length || enCours} onClick={() => void valider()}>Ajouter{choix.length > 1 ? ` ${choix.length} démarches` : ''}</button></footer></Boite>;
}

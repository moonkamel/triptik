'use client';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { majuscule } from '@/lib/messages';
import { CERFA, CONTACTS, lienCerfa, lienFiche, PORTAILS, type Modele } from '@/lib/social/catalogue';
import { CHAMPS, remplir, type Infos } from '@/lib/social/cerfa';
import type { Dossier } from '@/lib/social/types';
import { afficherTelephone } from '@/lib/telephone';
import { vigilance } from '@/lib/social/vigilance';
import { Boite, Icone } from '../base';
import { useOutil } from '../outil';

export const nomDe = (d: Pick<Dossier, 'prenom' | 'nom'>) => `${majuscule(d.prenom)} ${majuscule(d.nom)}`;
/** L'identifiant reste après le « # » : il n'arrive jamais dans les journaux du serveur. */
export const versDossier = (id: string) => `/suivi/dossier#${id}`;
export const Pastille = ({ d, grande }: { d: Pick<Dossier, 'prenom' | 'nom'>; grande?: boolean }) => <span className={grande ? 'pastille grande' : 'pastille'} aria-hidden="true">{(d.prenom[0] ?? '') + (d.nom[0] ?? '')}</span>;
export const Externe = ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}<span className="invisible"> (nouvel onglet)</span></a>;
export const LienDossier = ({ d, children }: { d: Dossier; children?: ReactNode }) => <Link className="vers-dossier" href={versDossier(d.id)}>{children ?? nomDe(d)}</Link>;

/** Texte libre surveillé : bloque les numéros et mots de passe, prévient si l'on parle de santé. */
export function TexteLibre({ nom, valeur, changer, lignes = 2, max = 2000, exemple }: { nom: string; valeur: string; changer: (t: string) => void; lignes?: number; max?: number; exemple?: string }) {
  const v = vigilance(valeur);
  return <div className="texte-libre"><label>{nom}<textarea rows={lignes} maxLength={max} value={valeur} placeholder={exemple} aria-invalid={v?.bloque || undefined} onChange={(e) => changer(e.target.value)} /></label>{v && <p className={v.bloque ? 'alerte grave' : 'alerte'} role="alert"><Icone nom="alerte" /> {v.texte}</p>}</div>;
}
export const interdit = (t: string) => !!vigilance(t)?.bloque;

const telecharger = (b: Uint8Array | ArrayBuffer, nom: string) => { const u = URL.createObjectURL(new Blob([b as BlobPart], { type: 'application/pdf' })), a = document.createElement('a'); a.href = u; a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); };
const INFOS: [keyof Infos, string, string?][] = [['nom', 'Nom de naissance'], ['prenom', 'Prénom'], ['naissance', 'Date de naissance', 'date'], ['telephone', 'Téléphone'], ['email', 'Mail'], ['complement', "Complément (chez, bâtiment)"], ['numero', 'Numéro'], ['voie', 'Rue'], ['codePostal', 'Code postal'], ['commune', 'Commune']];
export function Preremplir({ numero, dossier, fermer }: { numero: string; dossier?: Dossier; fermer: () => void }) {
  const o = useOutil(), [enCours, setEnCours] = useState(false), [fini, setFini] = useState<string | null>(null);
  const [i, setI] = useState<Infos>({ nom: dossier ? majuscule(dossier.nom) : '', prenom: dossier ? majuscule(dossier.prenom) : '', telephone: afficherTelephone(dossier?.telephone ?? ''), email: dossier?.email ?? '', naissance: '', numero: '', voie: '', complement: '', codePostal: '', commune: '' });
  async function creer() {
    setEnCours(true);
    try {
      const r = await fetch('/api/cerfa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ numero }) });
      if (!r.ok) throw new Error();
      const p = await remplir(await r.arrayBuffer(), numero, i); telecharger(p.pdf, `cerfa-${numero}.pdf`);
      setFini(r.headers.get('X-A-Jour') === 'oui' && !p.manques.length ? 'Formulaire téléchargé. Relisez-le, puis complétez les autres cases.' : "Formulaire téléchargé. L'administration l'a modifié ou une case n'a pas pu être remplie : relisez-le avec attention.");
    } catch { o.dire("Le site officiel ne répond pas. Ouvrez le formulaire vierge ou réessayez plus tard.", { erreur: true }); }
    setEnCours(false);
  }
  return <Boite titre={`Préremplir : ${CERFA[numero].titre}`} fermer={fermer}>
    <p className="confidentiel"><Icone nom="ok" /> Ces informations restent sur cet ordinateur. Elles ne sont ni envoyées, ni enregistrées.</p>
    <form onSubmit={(e) => { e.preventDefault(); void creer(); }}><div className="grille-champs">{INFOS.map(([k, n, type]) => <label key={k}>{n}<input type={type ?? 'text'} autoComplete="off" value={i[k]} maxLength={k === 'codePostal' ? 5 : 120} onChange={(e) => setI({ ...i, [k]: e.target.value })} /></label>)}</div>
      {fini && <p role="status" className="reussi"><Icone nom="ok" /> {fini}</p>}
      <footer><Externe href={lienCerfa(numero)} className="bouton">Formulaire vierge</Externe><button className="principal" disabled={enCours || !i.nom.trim()}>{enCours ? 'Préparation…' : 'Télécharger le PDF'}</button></footer></form>
  </Boite>;
}
export function LigneCerfa({ n, dossier }: { n: string; dossier?: Dossier }) {
  const [ouvert, setOuvert] = useState(false);
  return <li className="ligne-doc"><Icone nom="document" taille={20} /><span><strong>{CERFA[n].titre}</strong><small>Cerfa n° {n}</small></span>{n in CHAMPS && <button className="principal" onClick={() => setOuvert(true)}>Préremplir</button>}<Externe href={lienCerfa(n)} className="bouton">Ouvrir</Externe>{ouvert && <Preremplir numero={n} dossier={dossier} fermer={() => setOuvert(false)} />}</li>;
}
export const CarteContact = ({ c }: { c: (typeof CONTACTS)[string] }) => <li className="carte-contact"><strong>{c.nom}</strong>{c.adresse && <span>{c.adresse}</span>}<span className="rangee"><a className="bouton" href={`tel:${c.telephone.replace(/ /g, '')}`}><Icone nom="appel" /> {c.telephone}</a><Externe href={c.annuaire}>Horaires et fiche</Externe>{c.site && <Externe href={c.site}>Site</Externe>}</span></li>;

/** Guide d'une démarche : portails, formulaires, délais, recours, contacts. */
export function Guide({ m, dossier }: { m: Modele; dossier?: Dossier }) {
  return <div className="guide">
    <p>{m.pour}</p>{m.attention && <p className="alerte"><Icone nom="alerte" /> {m.attention}</p>}
    {m.guideSeul && <p className="confidentiel"><Icone nom="alerte" /> Guide seulement. Cette démarche ne s&apos;ajoute pas à un dossier : elle révélerait une information trop sensible.</p>}
    {!dossier && <div className="deux-colonnes serre"><section><h3>Étapes</h3><ol className="etapes">{m.etapes.map((e) => <li key={e}>{e}</li>)}</ol></section><section><h3>Pièces utiles</h3><ul className="puces">{m.pieces.map((e) => <li key={e}>{e}</li>)}</ul></section></div>}
    {(m.reponse || m.refus) && <dl className="delais">{m.reponse && <><dt>Délai</dt><dd>{m.reponse.texte}</dd></>}{m.refus && <><dt>En cas de refus</dt><dd>{m.refus}</dd></>}</dl>}
    {!!m.portails?.length && <><h3>Faire la démarche en ligne</h3><p className="rangee">{m.portails.map((p) => <Externe key={p} href={PORTAILS[p].url} className="bouton">{PORTAILS[p].nom}</Externe>)}</p></>}
    {!!m.cerfa?.length && <><h3>Formulaires</h3><ul className="docs">{m.cerfa.map((n) => <LigneCerfa key={n} n={n} dossier={dossier} />)}</ul></>}
    <h3>Guide officiel</h3><p className="rangee">{[{ id: m.fiche, nom: 'Fiche service-public' }, ...(m.fiches ?? [])].map((f) => <Externe key={f.id} href={lienFiche(f.id)} className="bouton">{f.nom}</Externe>)}</p><p className="aide">La fiche officielle fait foi : conditions, montants et pièces peuvent changer.</p>
    {!!m.contacts?.length && <><h3>Contacts</h3><ul className="contacts-suivi">{m.contacts.map((c) => <CarteContact key={c} c={CONTACTS[c]} />)}</ul></>}
  </div>;
}

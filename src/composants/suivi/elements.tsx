'use client';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { majuscule } from '@/lib/messages';
import { CERFA, CONTACTS, lienCerfa, lienFiche, PORTAILS, type Modele } from '@/lib/social/catalogue';
import { estRemplissable, INFOS_VIDES, remplir, type Infos } from '@/lib/social/cerfa';
import type { Dossier } from '@/lib/social/types';
import { afficherTelephone } from '@/lib/telephone';
import { vigilance } from '@/lib/social/vigilance';
import { Boite, Icone } from '../base';
import { useOutil } from '../outil';
import { useSuivi } from './etat';

export const nomDe = (d: Pick<Dossier, 'prenom' | 'nom'>) => `${majuscule(d.prenom)} ${majuscule(d.nom)}`;
/** L'identifiant reste après le « # » : il n'arrive jamais dans les journaux du serveur. */
export const versDossier = (id: string) => `/suivi/dossier#${id}`;
export const Pastille = ({ d, grande }: { d: Pick<Dossier, 'prenom' | 'nom'>; grande?: boolean }) => <span className={grande ? 'pastille grande' : 'pastille'} aria-hidden="true">{(d.prenom[0] ?? '') + (d.nom[0] ?? '')}</span>;
export const Externe = ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}<span className="invisible"> (nouvel onglet)</span></a>;
/** Même règle : l'identifiant de la demande reste après le « # ». */
export const versDemande = (id: string) => `/suivi/demande#${id}`;
export const LienDossier = ({ d, children }: { d: Dossier; children?: ReactNode }) => <Link className="vers-dossier" href={versDossier(d.id)}>{children ?? nomDe(d)}</Link>;

/** Texte libre surveillé : bloque les numéros et mots de passe, prévient si l'on parle de santé. */
export function TexteLibre({ nom, valeur, changer, lignes = 2, max = 2000, exemple }: { nom: string; valeur: string; changer: (t: string) => void; lignes?: number; max?: number; exemple?: string }) {
  const v = vigilance(valeur);
  return <div className="texte-libre"><label>{nom}<textarea rows={lignes} maxLength={max} value={valeur} placeholder={exemple} aria-invalid={v?.bloque || undefined} onChange={(e) => changer(e.target.value)} /></label>{v && <p className={v.bloque ? 'alerte grave' : 'alerte'} role="alert"><Icone nom="alerte" /> {v.texte}</p>}</div>;
}
export const interdit = (t: string) => !!vigilance(t)?.bloque;

export const telecharger = (b: Uint8Array | ArrayBuffer, nom: string, type = 'application/pdf') => { const u = URL.createObjectURL(new Blob([b as BlobPart], { type })), a = document.createElement('a'); a.href = u; a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); };
/** Formulaire vierge, pris sur le site officiel. Seul son numéro est transmis. */
export async function vierge(numero: string): Promise<{ pdf: ArrayBuffer; aJour: boolean }> {
  const r = await fetch('/api/cerfa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ numero }) });
  if (!r.ok) throw new Error('FORMULAIRE'); return { pdf: await r.arrayBuffer(), aJour: r.headers.get('X-A-Jour') === 'oui' };
}
/** Les informations d'une personne, saisies une seule fois par visite et partagées entre ses formulaires. */
export function useInfos(d?: Dossier): [Infos, (i: Infos) => void] {
  const s = useSuivi(), [seul, setSeul] = useState(INFOS_VIDES);
  if (!d) return [seul, setSeul];
  return [s.infos[d.id] ?? infosDepart(d), (i) => s.setInfos((l) => ({ ...l, [d.id]: i }))];
}
export const infosDepart = (d: Dossier): Infos => ({ ...INFOS_VIDES, nom: majuscule(d.nom), prenom: majuscule(d.prenom), telephone: afficherTelephone(d.telephone), email: d.email });
const INFOS: [keyof Infos, string, string?][] = [['nom', 'Nom de naissance'], ['prenom', 'Prénom'], ['naissance', 'Date de naissance', 'date'], ['lieuNaissance', 'Ville de naissance'], ['paysNaissance', 'Pays de naissance'], ['nationalite', 'Nationalité'], ['telephone', 'Téléphone'], ['email', 'Mail'], ['complement', "Complément (chez, bâtiment)"], ['numero', 'Numéro'], ['voie', 'Rue'], ['codePostal', 'Code postal'], ['commune', 'Commune']];
export const NOMS_INFOS = INFOS.map(([k, n]) => [k, n] as const);
export function ChampsInfos({ i, changer }: { i: Infos; changer: (i: Infos) => void }) {
  return <div className="grille-champs"><label>Civilité<select value={i.civilite} onChange={(e) => changer({ ...i, civilite: e.target.value as Infos['civilite'] })}><option value="">À choisir</option><option value="F">Madame</option><option value="M">Monsieur</option></select></label>{INFOS.map(([k, n, type]) => <label key={k}>{n}<input type={type ?? 'text'} autoComplete="off" value={i[k]} maxLength={k === 'codePostal' ? 5 : 120} onChange={(e) => changer({ ...i, [k]: e.target.value })} /></label>)}</div>;
}
export const Confidentiel = () => <p className="confidentiel"><Icone nom="ok" /> Ces informations restent sur cet ordinateur. Elles ne sont ni envoyées, ni enregistrées.</p>;
export const RELIRE = 'Relisez-le, puis complétez les autres cases.', CHANGE = "L'administration a modifié ce formulaire, ou une case n'a pas pu être remplie : relisez-le avec attention.";
export function Preremplir({ numero, dossier, fermer }: { numero: string; dossier?: Dossier; fermer: () => void }) {
  const o = useOutil(), [enCours, setEnCours] = useState(false), [fini, setFini] = useState<string | null>(null), [i, setI] = useInfos(dossier);
  async function creer() {
    setEnCours(true);
    try { const v = await vierge(numero), p = await remplir(v.pdf, numero, i, v.aJour); telecharger(p.pdf, `cerfa-${numero}.pdf`); setFini(`Formulaire téléchargé. ${v.aJour && !p.manques.length ? RELIRE : CHANGE}`); }
    catch { o.dire("Le site officiel ne répond pas. Ouvrez le formulaire vierge ou réessayez plus tard.", { erreur: true }); }
    setEnCours(false);
  }
  return <Boite titre={`Préremplir : ${CERFA[numero].titre}`} fermer={fermer}><Confidentiel />
    <form onSubmit={(e) => { e.preventDefault(); void creer(); }}><ChampsInfos i={i} changer={setI} />
      {fini && <p role="status" className="reussi"><Icone nom="ok" /> {fini}</p>}
      <footer><Externe href={lienCerfa(numero)} className="bouton">Formulaire vierge</Externe><button className="principal" disabled={enCours || !i.nom.trim()}>{enCours ? 'Préparation…' : 'Télécharger le PDF'}</button></footer></form>
  </Boite>;
}
export function LigneCerfa({ n, dossier }: { n: string; dossier?: Dossier }) {
  const [ouvert, setOuvert] = useState(false);
  return <li className="ligne-doc"><Icone nom="document" taille={20} /><span><strong>{CERFA[n].titre}</strong><small>Cerfa n° {n}</small></span>{estRemplissable(n) && <button className="principal" onClick={() => setOuvert(true)}>Préremplir</button>}<Externe href={lienCerfa(n)} className="bouton">Ouvrir</Externe>{ouvert && <Preremplir numero={n} dossier={dossier} fermer={() => setOuvert(false)} />}</li>;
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

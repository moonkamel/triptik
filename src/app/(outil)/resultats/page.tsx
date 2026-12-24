'use client';
import { useState } from 'react';
import { Boite, Etiquette, Icone, Vide } from '@/composants/base';
import { useOutil } from '@/composants/outil';
import { majuscule, nomPrescripteur } from '@/lib/messages';
import { afficherTelephone, estMobile } from '@/lib/telephone';
import { LIBELLE_DECISION } from '@/lib/types';

const RANG = { a_envoyer: 0, a_relancer: 1, repondu: 2, attente: 3, fait: 4 };
export default function Resultats() {
  const o = useOutil(), [appel, setAppel] = useState<string | null>(null);
  const l = [...o.annonces].map(([id, a]) => ({ c: o.candidats.get(id)!, a, e: o.evaluations.get(id)! })).filter((x) => x.c)
    .sort((x, y) => RANG[x.a.candidat] - RANG[y.a.candidat] || (x.a.prescripteur === 'fait' ? 1 : 0) - (y.a.prescripteur === 'fait' ? 1 : 0) || x.c.nom.localeCompare(y.c.nom));
  const ca = appel ? o.candidats.get(appel) : null;
  if (!l.length) return <main id="contenu"><h1>Annoncer les résultats</h1><Vide>Les messages seront prêts ici après la validation du comité.</Vide></main>;
  return (
    <main id="contenu"><h1>Annoncer les résultats</h1>
      <div className="cadre-table"><table><thead><tr><th>Candidat</th><th>Décision</th><th>Annonce au candidat</th><th>Prescripteur</th><th>Rentrée</th></tr></thead>
        <tbody>{l.map(({ c, a, e }) => { const ecrire = (modele: string) => o.ecrire({ candidats: [c.id], cible: 'candidat', modele }), joignable = estMobile(c.telephone) || !!c.email, p = o.prescripteurs.get(c.prescripteur_id ?? ''); return (
          <tr key={c.id}><td><button className="nom" onClick={() => o.ouvrirFiche(c.id)}><strong>{majuscule(c.prenom)} {majuscule(c.nom)}</strong></button></td><td>{LIBELLE_DECISION[e.decision!]}</td>
            <td><div className="rangee">{c.ne_plus_contacter ? <Etiquette ton="rouge" icone="non">Ne plus contacter</Etiquette>
              : a.candidat === 'a_envoyer' ? <>{a.modele === 'refus' && <button className="principal" disabled={!c.telephone} onClick={() => setAppel(c.id)}><Icone nom="appel" /> Appeler d&apos;abord (conseillé)</button>}<button className={a.modele === 'refus' ? '' : 'principal'} disabled={!joignable} onClick={() => ecrire(a.modele)}><Icone nom="sms" /> {joignable ? 'Écrire' : 'Pas de portable'}</button>{a.modele !== 'refus' && !joignable && c.telephone && <button onClick={() => setAppel(c.id)}>Appeler</button>}</>
              : a.candidat === 'a_relancer' ? <><Etiquette ton="orange" icone="alerte">Sans réponse</Etiquette><button className="principal" disabled={!joignable} onClick={() => ecrire('integration')}>Relancer</button></>
              : a.candidat === 'attente' ? <Etiquette ton="bleu" icone="attente">Réponse attendue</Etiquette>
              : a.candidat === 'repondu' ? <><Etiquette ton={a.reponse === 'oui' ? 'vert' : 'orange'} icone="retour">{a.reponse === 'oui' ? 'A répondu OUI' : a.reponse === 'non' ? 'A répondu NON' : 'A répondu'}</Etiquette>{a.reponse !== 'oui' && c.etape !== 'sorti' && <button onClick={() => o.sortir(c.id)}>Choisir la suite</button>}</> : <Etiquette ton="vert" icone="ok">Annoncé</Etiquette>}
              {(a.candidat === 'attente' || a.candidat === 'a_relancer') && <span className="rangee">Réponse : <button onClick={() => o.agir(c.id, 'reponse', { de: 'candidat', contenu: 'oui', canal: 'sms' })}>Oui</button><button onClick={() => o.agir(c.id, 'reponse', { de: 'candidat', contenu: 'non', canal: 'sms' })}>Non</button></span>}</div></td>
            <td>{!p ? 'Non renseigné' : a.prescripteur === 'fait' ? <Etiquette ton="vert" icone="ok">Informé</Etiquette> : <button disabled={c.ne_plus_contacter || (!p.email && !estMobile(p.telephone))} onClick={() => o.ecrire({ candidats: [c.id], cible: 'prescripteur', canal: p.email ? 'mail' : 'sms', modele: 'prescripteur_resultat' })}><Icone nom="mail" /> Informer {nomPrescripteur(p)}</button>}</td>
            <td>{a.rentree === 'fait' ? <Etiquette ton="vert" icone="ok">Message envoyé</Etiquette> : a.rentree === 'a_envoyer' ? <button className="principal" onClick={() => ecrire('rentree')}>Envoyer le rappel de rentrée</button> : a.modele === 'integration' ? 'Après sa réponse' : ''}</td></tr>); })}</tbody></table></div>
      {ca && <Boite titre={`Appeler ${majuscule(ca.prenom)} ${majuscule(ca.nom)}`} fermer={() => setAppel(null)}><a className="numero" href={`tel:${ca.telephone}`}>{afficherTelephone(ca.telephone)}</a><p>Annoncez le résultat avec des mots simples. Ne donnez pas le motif détaillé.</p>
        <footer><button onClick={async () => { if (await o.agir(ca.id, 'appel', { resultat: 'ne_repond_pas' })) setAppel(null); }}>Ne répond pas</button><button className="principal" onClick={async () => { if (await o.agir(ca.id, 'appel', { resultat: 'annonce' })) setAppel(null); }}>Résultat annoncé</button></footer></Boite>}
    </main>);
}

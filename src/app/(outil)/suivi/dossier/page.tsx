'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Boite, Copier, Etiquette, Icone, Vide } from '@/composants/base';
import { useOutil } from '@/composants/outil';
import { useGestes } from '@/composants/suivi/actions';
import { Courrier } from '@/composants/suivi/courrier';
import { CarteDemarche, NouvelleDemarche } from '@/composants/suivi/demarche';
import { interdit, nomDe, Pastille, TexteLibre } from '@/composants/suivi/elements';
import { useSuivi } from '@/composants/suivi/etat';
import { Papiers } from '@/composants/suivi/papiers';
import { FeuilleDeRoute } from '@/composants/suivi/feuille';
import { Preparation } from '@/composants/suivi/preparation';
import { Reporter } from '@/composants/suivi/prevenir';
import { dateChiffres, dateLongue, heure, ilYa, instantParis, jourParis, minutesParis, plusJours } from '@/lib/dates';
import { finConservation, taches } from '@/lib/social/journee';
import { prochaine, prochainRdv } from '@/lib/social/parcours';
import { LETTRES, type Lettre } from '@/lib/social/lettres';
import { ETATS_DEMARCHE, ouverte, TYPES_EVENEMENT, type Dossier, type Evenement, type TypeEvenement } from '@/lib/social/types';
import { afficherTelephone, normaliserTelephone } from '@/lib/telephone';

export default function PageDossier() {
  const s = useSuivi(), [id, setId] = useState<string | null>(null);
  useEffect(() => { const lire = () => setId(location.hash.slice(1)); lire(); addEventListener('hashchange', lire); return () => removeEventListener('hashchange', lire); }, []);
  const d = s.dossiers.find((x) => x.id === id);
  if (id === null) return <main id="contenu" className="suivi" />;
  return d ? <Fiche key={d.id} d={d} /> : <main id="contenu" className="suivi"><Vide>Ce dossier n&apos;existe pas ou plus.</Vide><p className="centre"><Link href="/suivi/personnes">Voir les personnes suivies</Link></p></main>;
}
function Fiche({ d }: { d: Dossier }) {
  const o = useOutil(), s = useSuivi(), route = useRouter(), auj = jourParis(o.maintenant), [boite, setBoite] = useState<'demarche' | 'coordonnees' | 'supprimer' | 'feuille' | 'preparer' | null>(null), [report, setReport] = useState<Evenement | null>(null), g = useGestes(), [occupe, setOccupe] = useState(false), [lettre, setLettre] = useState<Lettre | null>(null), [mot, setMot] = useState('');
  const dem = s.demarches.filter((x) => x.dossier_id === d.id), evts = s.evenements.filter((x) => x.dossier_id === d.id), prevus = evts.filter((e) => e.type === 'rdv' && !e.fait).reverse(), passes = evts.filter((e) => e.type !== 'rdv' || e.fait), t = taches([d], dem, evts, o.maintenant, s.documents), maj = (x: object, dit?: string) => s.modifier('suivi_dossiers', d, x, dit);
  const [objectif, setObjectif] = useState(''), autres = dem.filter((x) => !ouverte(x)), suite = prochaine(dem), rdv = prochainRdv(evts, o.maintenant);
  return <main id="contenu" className="suivi dossier">
    <header className="tete-dossier"><Pastille d={d} grande /><div><h1>{nomDe(d)}</h1><p>{s.groupes.find((g) => g.id === d.groupe_id)?.nom} · Dernier contact {ilYa(d.dernier_contact, o.maintenant)}{d.statut === 'clos' && ' · Dossier clos'}</p>
      <p className="rangee">{d.telephone && <a className="bouton" href={`tel:${d.telephone}`}><Icone nom="appel" /> {afficherTelephone(d.telephone)}</a>}{d.email && <Copier texte={d.email}><Icone nom="mail" /> {d.email}</Copier>}<button onClick={() => setBoite('coordonnees')}>Modifier</button><button onClick={() => print()}><Icone nom="document" /> Imprimer le dossier</button></p></div>
      {t.length > 0 && <ul className="alertes-dossier">{t.slice(0, 3).map((k) => <li key={k.cle}><Etiquette ton={k.ton} icone="attente">{k.titre}</Etiquette> <span>{k.detail}</span></li>)}</ul>}</header>
    <section className="suite" aria-label="Prochaine étape"><div>{suite ? <><p>Prochaine étape · {suite.x.titre}</p><strong>{suite.suivante!.texte}</strong></> : <strong>{dem.some(ouverte) ? 'Toutes les étapes sont faites. Clôturez les démarches terminées.' : 'Ajoutez une première démarche.'}</strong>}{rdv && <p>Prochain rendez-vous : {dateLongue(rdv.quand)} à {heure(rdv.quand)}</p>}</div>
      <p className="rangee">{suite && <button className="jaune" disabled={occupe} onClick={async () => { setOccupe(true); await g.cocher(suite.x, suite.suivante!.cle); setOccupe(false); }}>C&apos;est fait</button>}<button onClick={() => setBoite('preparer')}>Préparer le rendez-vous</button><button onClick={() => setBoite('feuille')}>Feuille de route</button></p></section>
    <div className="colonnes-dossier"><div>
      <section className="bloc"><div className="titre"><h2>Démarches</h2><button className="principal" onClick={() => setBoite('demarche')}>Ajouter</button></div>
        {dem.some(ouverte) ? <ul className="demarches">{dem.filter(ouverte).map((x) => <CarteDemarche key={x.id} x={x} dossier={d} />)}</ul> : <Vide>Aucune démarche ouverte.</Vide>}
        {autres.length > 0 && <details><summary>{autres.length} démarche{autres.length > 1 ? 's' : ''} terminée{autres.length > 1 ? 's' : ''} ou abandonnée{autres.length > 1 ? 's' : ''}</summary><ul className="demarches">{autres.map((x) => <CarteDemarche key={x.id} x={x} dossier={d} />)}</ul></details>}</section>
      <Papiers d={d} />
      <section className="bloc"><h2>Courriers</h2><div className="rangee">{LETTRES.map((l) => <button key={l.code} onClick={() => setLettre(l)}>{l.titre}</button>)}</div></section>
    </div><div>
      <section className="bloc"><h2>Objectifs</h2><ul className="cases">{d.objectifs.map((x, i) => <li key={i} className="objectif"><label className="case"><input type="checkbox" checked={x.fait} onChange={() => void maj({ objectifs: d.objectifs.map((y, j) => (j === i ? { ...y, fait: !y.fait } : y)) }, '')} />{x.fait ? <s>{x.texte}</s> : x.texte}</label><button className="discret" aria-label={`Retirer l'objectif ${x.texte}`} onClick={() => void maj({ objectifs: d.objectifs.filter((_, j) => j !== i) })}><Icone nom="non" /></button></li>)}</ul>
        <form className="ajout-ligne" onSubmit={(e) => { e.preventDefault(); const x = objectif.trim(); if (x && !interdit(x)) void maj({ objectifs: [...d.objectifs, { texte: x, fait: false }] }).then((ok) => ok && setObjectif('')); }}><input aria-label="Nouvel objectif" placeholder="Trouver un logement d'ici juin" maxLength={150} value={objectif} onChange={(e) => setObjectif(e.target.value)} /><button disabled={!objectif.trim() || interdit(objectif)}>Ajouter</button></form></section>
      <section className="bloc"><h2>Rendez-vous et échanges</h2><Noter d={d} />
        {prevus.length > 0 && <ul className="agenda">{prevus.map((e) => <li key={e.id}><time dateTime={e.quand}>{dateLongue(e.quand)}, {heure(e.quand)}</time><div><strong>Rendez-vous</strong>{e.texte && <span>{e.texte}</span>}</div>{jourParis(e.quand) <= auj && <button onClick={() => void s.modifier('suivi_evenements', e, { fait: true }, 'Rendez-vous confirmé', { fait: false })}>A eu lieu</button>}<button onClick={() => setReport(e)}>Changer la date</button><button className="discret" onClick={() => void s.supprimer('suivi_evenements', e.id, 'Rendez-vous retiré')}>Retirer</button></li>)}</ul>}
        <ul className="fil">{passes.map((e) => <li key={e.id}><span className="fil-type"><strong>{TYPES_EVENEMENT[e.type]}</strong> {dateChiffres(e.quand)}</span>{e.texte && <p>{e.texte}</p>}<button className="discret" aria-label={`Supprimer : ${TYPES_EVENEMENT[e.type]} du ${dateChiffres(e.quand)}`} onClick={() => { if (confirm('Supprimer cette ligne ?')) void s.supprimer('suivi_evenements', e.id); }}><Icone nom="non" /></button></li>)}</ul></section>
      <section className="bloc"><h2>Cadre du suivi</h2><dl className="cadre-suivi"><dt>Informée le</dt><dd>{dateChiffres(d.informe_le)}</dd><dt>Fin du mandat Aidants Connect</dt><dd><input type="date" aria-label="Fin du mandat Aidants Connect" value={d.mandat_fin ?? ''} onChange={(e) => { if (!e.target.value || e.target.value > '2020') void maj({ mandat_fin: e.target.value || null }); }} /></dd><dt>À supprimer au plus tard</dt><dd>{dateChiffres(finConservation(d))}</dd></dl>
        <p className="rangee">{d.statut === 'actif' ? <button onClick={() => void maj({ statut: 'clos', clos_le: auj }, 'Dossier clos')}>Clore le dossier</button> : <button onClick={() => void maj({ statut: 'actif', clos_le: null }, 'Dossier rouvert')}>Rouvrir le dossier</button>}<button className="discret" onClick={() => setBoite('supprimer')}>Supprimer le dossier</button></p></section>
    </div></div>
    <article className="papier"><h1>Dossier de suivi : {nomDe(d)}</h1><p>Imprimé le {dateChiffres(auj)}. Document confidentiel.</p><p>Téléphone : {afficherTelephone(d.telephone) || 'non renseigné'}. Mail : {d.email || 'non renseigné'}. Information remise le {dateChiffres(d.informe_le)}. {d.mandat_fin ? `Mandat jusqu'au ${dateChiffres(d.mandat_fin)}.` : ''}</p>
      <h2>Objectifs</h2><ul>{d.objectifs.map((x, i) => <li key={i}>{x.texte}{x.fait ? ' (atteint)' : ''}</li>)}</ul><h2>Démarches</h2><ul>{dem.map((x) => <li key={x.id}>{x.titre} : {ETATS_DEMARCHE[x.etat].toLowerCase()}{x.deposee_le ? `, déposée le ${dateChiffres(x.deposee_le)}` : ''}{x.echeance && ouverte(x) ? `, échéance le ${dateChiffres(x.echeance)}` : ''}{x.note ? `. ${x.note}` : ''}</li>)}</ul>
      <h2>Rendez-vous et échanges</h2><ul>{evts.map((e) => <li key={e.id}>{dateChiffres(e.quand)}, {TYPES_EVENEMENT[e.type].toLowerCase()}{e.fait ? '' : ' prévu'}{e.texte ? ` : ${e.texte}` : ''}</li>)}</ul></article>
    {boite === 'feuille' && <FeuilleDeRoute d={d} fermer={() => setBoite(null)} />}{boite === 'preparer' && <Preparation d={d} e={rdv ?? undefined} fermer={() => setBoite(null)} />}{report && <Reporter e={report} d={d} fermer={() => setReport(null)} />}
    {boite === 'demarche' && <NouvelleDemarche dossier={d} fermer={() => setBoite(null)} />}{boite === 'coordonnees' && <Coordonnees d={d} fermer={() => setBoite(null)} />}{lettre && <Courrier key={lettre.code} lettre={lettre} dossier={d} fermer={() => setLettre(null)} />}
    {boite === 'supprimer' && <Boite titre="Supprimer le dossier" fermer={() => setBoite(null)}><p>Les démarches, rendez-vous, notes et papiers reçus de {nomDe(d)} seront effacés. On ne peut pas revenir en arrière.</p><label>Écrivez SUPPRIMER pour confirmer<input value={mot} onChange={(e) => setMot(e.target.value)} /></label><footer><button onClick={() => setBoite(null)}>Annuler</button><button className="danger" disabled={mot !== 'SUPPRIMER'} onClick={async () => { if (await s.supprimer('suivi_dossiers', d.id, 'Dossier supprimé')) route.push('/suivi/personnes'); }}>Supprimer définitivement</button></footer></Boite>}
  </main>;
}
function Noter({ d }: { d: Dossier }) {
  const o = useOutil(), s = useSuivi(), auj = jourParis(o.maintenant), m = minutesParis(o.maintenant), h = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const [type, setType] = useState<TypeEvenement>('appel'), [jour, setJour] = useState(auj), [hm, setHm] = useState('10:00'), [texte, setTexte] = useState(''), [cle, setCle] = useState(() => crypto.randomUUID()), [enCours, setEnCours] = useState(false);
  const rdv = type === 'rdv', ok = !!jour && jour > '2020' && jour <= plusJours(auj, 730) && (rdv ? !!hm : jour <= auj) && (type !== 'note' || !!texte.trim()) && !interdit(texte);
  async function valider() {
    setEnCours(true); const quand = instantParis(jour, rdv ? hm : jour === auj ? h : '12:00');
    if (await s.creer('suivi_evenements', [{ id: cle, dossier_id: d.id, type, quand, texte: texte.trim(), fait: !rdv || quand < o.maintenant.toISOString() }], rdv ? 'Rendez-vous noté' : 'Échange noté')) { setTexte(''); setJour(auj); setCle(crypto.randomUUID()); }
    setEnCours(false);
  }
  return <form className="noter" onSubmit={(e) => { e.preventDefault(); void valider(); }}><div className="segments" role="group" aria-label="Type">{(Object.keys(TYPES_EVENEMENT) as TypeEvenement[]).map((k) => <button type="button" key={k} aria-pressed={type === k} onClick={() => setType(k)}>{TYPES_EVENEMENT[k]}</button>)}</div>
    <div className="ligne-champs"><label>Date<input type="date" max={rdv ? undefined : auj} value={jour} onChange={(e) => setJour(e.target.value)} /></label>{rdv && <label>Heure<input type="time" value={hm} onChange={(e) => setHm(e.target.value)} /></label>}</div>
    <TexteLibre nom={rdv ? 'Objet du rendez-vous' : "Ce qu'il faut retenir"} valeur={texte} changer={setTexte} /><p className="aide">Uniquement ce qui sert au suivi. Pas de santé, pas de mot de passe.</p><button className="principal" disabled={!ok || enCours}>{rdv ? 'Noter le rendez-vous' : 'Enregistrer'}</button></form>;
}
function Coordonnees({ d, fermer }: { d: Dossier; fermer: () => void }) {
  const s = useSuivi(), [x, setX] = useState({ prenom: d.prenom, nom: d.nom, telephone: afficherTelephone(d.telephone), email: d.email }), [g, setG] = useState(d.groupe_id), tel = normaliserTelephone(x.telephone);
  return <Boite titre="Modifier les coordonnées" fermer={fermer}><div className="grille-champs">{([['prenom', 'Prénom'], ['nom', 'Nom'], ['telephone', 'Téléphone'], ['email', 'Mail']] as const).map(([k, n]) => <label key={k}>{n}<input type={k === 'email' ? 'email' : 'text'} maxLength={100} value={x[k]} aria-invalid={(k === 'telephone' && tel === null) || undefined} onChange={(e) => setX({ ...x, [k]: e.target.value })} /></label>)}<label>Session<select value={g} onChange={(e) => setG(e.target.value)}>{s.groupes.map((k) => <option key={k.id} value={k.id}>{k.nom}</option>)}</select></label></div>
    <footer><button onClick={fermer}>Annuler</button><button className="principal" disabled={!x.prenom.trim() || !x.nom.trim() || tel === null} onClick={async () => { if (await s.modifier('suivi_dossiers', d, { prenom: x.prenom.trim(), nom: x.nom.trim(), telephone: tel ?? '', email: x.email.trim(), groupe_id: g })) fermer(); }}>Enregistrer</button></footer></Boite>;
}

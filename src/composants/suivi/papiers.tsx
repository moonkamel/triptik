'use client';
// Papiers envoyés par la personne avec son lien : créer le lien, ouvrir, vérifier, effacer.
import { useEffect, useState } from 'react';
import { dateChiffres, dateLongue, jourParis } from '@/lib/dates';
import { empreinteDe, messageDepot, nouveauJeton, piecesPossibles, sansDouble, type PieceDemandee } from '@/lib/social/depot';
import { etatDemarche } from '@/lib/social/parcours';
import { ouverte, type Demarche, type Document, type Dossier } from '@/lib/social/types';
import { sb } from '@/lib/supabase';
import { Boite, Etiquette, Icone, Vide } from '../base';
import { useOutil } from '../outil';
import { interdit, telecharger } from './elements';
import { useSuivi } from './etat';
import { Prevenir, useSignature } from './prevenir';

const ECHEC = "L'action n'a pas abouti. Vérifiez la connexion puis recommencez.";
const appeler = (corps: object) => fetch('/api/documents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
const fichier = (k: Document) => `${k.titre.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50) || 'papier'}.${k.type === 'image/jpeg' ? 'jpg' : 'pdf'}`;

export function NouveauLien({ d, x, fermer }: { d: Dossier; x?: Demarche; fermer: () => void }) {
  const o = useOutil(), s = useSuivi(), [moi, tel] = useSignature(), [actif, setActif] = useState<boolean | null>(null), [cree, setCree] = useState(''), [occupe, setOccupe] = useState(false), [jours, setJours] = useState(7), [autre, setAutre] = useState('');
  const [possibles, setPossibles] = useState<PieceDemandee[]>(() => sansDouble(piecesPossibles(x ? [x] : s.demarches.filter((k) => k.dossier_id === d.id), s.documents))), [non, setNon] = useState<string[]>([]);
  useEffect(() => { let ok = true; appeler({ actif: true }).then((r) => r.json()).then((r) => ok && setActif(r.actif === true)).catch(() => ok && setActif(false)); return () => { ok = false; }; }, []);
  const choisies = possibles.filter((k) => !non.includes(k.t)), ajout = autre.trim(), ajoutOk = !!ajout && !interdit(ajout) && possibles.length < 20 && !possibles.some((k) => k.t.toLowerCase() === ajout.toLowerCase());
  async function creer() {
    if (occupe) return; setOccupe(true);
    const jeton = nouveauJeton(), { error } = await sb.rpc('lien_creer', { p_dossier: d.id, p_empreinte: await empreinteDe(jeton), p_pieces: choisies, p_jours: jours });
    setOccupe(false);
    if (error) return o.dire(ECHEC, { erreur: true });
    setCree(`${location.origin}/depot#${jeton}`); void s.charger();
  }
  if (cree) return <Prevenir d={d} titre="Envoyer le lien de dépôt" objet="Vos papiers" depart={messageDepot(d, cree, dateChiffres(new Date(o.maintenant.getTime() + jours * 864e5).toISOString()), moi, tel)} trace="Lien de dépôt envoyé" fermer={fermer} annuler={{ nom: 'Couper ce lien', faire: () => { fermer(); void couper(d, s.charger, o.dire); } }} />;
  return <Boite titre="Lien pour envoyer ses papiers" fermer={fermer}>
    {actif === false ? <p className="alerte"><Icone nom="alerte" /> Le lien de dépôt n&apos;est pas encore activé. Demandez au responsable.</p> : <>
    <p>La personne photographie ses papiers avec son téléphone. Ils arrivent chiffrés dans son dossier.</p>
    <fieldset><legend>Papiers à demander</legend>{possibles.map((k) => <label key={k.t} className="case"><input type="checkbox" checked={!non.includes(k.t)} onChange={() => setNon(non.includes(k.t) ? non.filter((y) => y !== k.t) : [...non, k.t])} />{k.t}</label>)}{!possibles.length && <p>Aucun papier manquant. Ajoutez-en un ci-dessous.</p>}
      <form className="ajout-ligne" onSubmit={(e) => { e.preventDefault(); if (ajoutOk) { setPossibles([...possibles, { x: null, p: '', t: ajout }]); setAutre(''); } }}><input aria-label="Autre papier" placeholder="Autre papier" maxLength={80} value={autre} onChange={(e) => setAutre(e.target.value)} /><button disabled={!ajoutOk}>Ajouter</button></form></fieldset>
    <p className="aide">Pas de papier médical ni de carte Vitale.</p>
    <label>Le lien marche pendant<select value={jours} onChange={(e) => setJours(Number(e.target.value))}><option value={2}>2 jours</option><option value={7}>7 jours</option><option value={14}>14 jours</option></select></label>
    <footer><button onClick={fermer}>Annuler</button><button className="principal" disabled={!actif || occupe || !choisies.length || choisies.length > 20} onClick={() => void creer()}>Créer le lien</button></footer></>}
  </Boite>;
}
async function couper(d: Dossier, charger: () => Promise<void>, dire: (t: string, x?: { erreur?: boolean }) => void) {
  const { error } = await sb.rpc('lien_couper', { p_dossier: d.id }); await charger(); dire(error ? ECHEC : 'Lien coupé', { erreur: !!error });
}
export function ListePapiers({ d, docs }: { d: Dossier; docs: Document[] }) {
  const o = useOutil(), s = useSuivi(), [vu, setVu] = useState<{ k: Document; url: string } | null>(null), [occupe, setOccupe] = useState('');
  useEffect(() => () => { if (vu) URL.revokeObjectURL(vu.url); }, [vu]);
  const pris = async (k: Document, f: () => Promise<void>) => { if (occupe) return; setOccupe(k.id); try { await f(); } catch { o.dire(ECHEC, { erreur: true }); } setOccupe(''); };
  const contenu = async (k: Document) => { const r = await appeler({ id: k.id }); if (!r.ok) throw new Error('PAPIER'); return r.arrayBuffer(); };
  const enregistrer = (k: Document) => pris(k, async () => { telecharger(await contenu(k), fichier(k), k.type); o.dire('Téléchargé. Supprimez le fichier de l’ordinateur une fois la demande envoyée.'); await s.charger(); });
  const ouvrir = (k: Document) => (k.type === 'application/pdf' ? enregistrer(k) : pris(k, async () => { setVu({ k, url: URL.createObjectURL(new Blob([await contenu(k)], { type: k.type })) }); await s.charger(); }));
  // Le papier est coché dans toutes les demandes ouvertes qui le réclament, par la personne qui l'a vérifié.
  const valider = (k: Document) => pris(k, async () => {
    const { error } = await sb.from('suivi_documents').update({ valide: true }).eq('id', k.id); if (error) throw error; setVu(null);
    for (const x of s.demarches.filter((y) => y.dossier_id === d.id && ouverte(y))) { const p = etatDemarche(x).papiers.filter((y) => !y.fait && ((x.id === k.demarche_id && y.cle === k.piece) || y.texte.toLowerCase() === k.titre.toLowerCase())).map((y) => y.cle); if (p.length && !(await s.modifier('suivi_demarches', x, { fait: [...x.fait, ...p] }, ''))) return; }
    await s.charger(); o.dire('Papier vérifié');
  });
  const effacer = (k: Document) => { if (confirm(`Effacer « ${k.titre} » ? On ne peut pas revenir en arrière.`)) void pris(k, async () => { setVu(null); await s.supprimer('suivi_documents', k.id, 'Papier effacé'); }); };
  const garder = (k: Document) => pris(k, async () => { const { error } = await sb.rpc('document_garder', { p_id: k.id }); if (error) throw error; await s.charger(); o.dire('Gardé 90 jours de plus'); });
  if (!docs.length) return null;
  const bientot = (k: Document) => Date.parse(k.efface_le) - o.maintenant.getTime() < 15 * 864e5;
  return <><ul className="docs papiers-recus" aria-label="Papiers reçus">{docs.map((k) => <li key={k.id} className="ligne-doc"><Icone nom={k.type === 'application/pdf' ? 'document' : 'fichier'} taille={20} /><span><strong>{k.titre}</strong><small>Reçu le {dateChiffres(k.recu_le)}. S&apos;efface le {dateChiffres(k.efface_le)}.</small></span><Etiquette ton={k.valide ? 'vert' : 'orange'}>{k.valide ? 'Vérifié' : 'À vérifier'}</Etiquette>
    <button className={k.valide ? '' : 'principal'} disabled={!!occupe} onClick={() => void ouvrir(k)}>{occupe === k.id ? 'Un instant…' : k.type === 'application/pdf' ? 'Télécharger' : 'Ouvrir'}</button>{!k.valide && <button disabled={!!occupe} onClick={() => void valider(k)}>C&apos;est bon</button>}{bientot(k) && <button disabled={!!occupe} onClick={() => void garder(k)}>Garder encore</button>}<button className="discret" disabled={!!occupe} aria-label={`Effacer ${k.titre}`} onClick={() => effacer(k)}><Icone nom="non" /></button></li>)}</ul>
    {vu && <Boite titre={vu.k.titre} fermer={() => setVu(null)} large><img className="papier-vu" src={vu.url} alt={`Papier reçu : ${vu.k.titre}`} />
      <footer><button className="discret" onClick={() => effacer(vu.k)}>Effacer</button><button onClick={() => void enregistrer(vu.k)}>Télécharger</button>{!vu.k.valide && <button className="principal" disabled={!!occupe} onClick={() => void valider(vu.k)}>C&apos;est bon</button>}</footer></Boite>}</>;
}
/** Dans le dossier : tous les papiers reçus et l'état du lien. */
export function Papiers({ d }: { d: Dossier }) {
  const o = useOutil(), s = useSuivi(), [neuf, setNeuf] = useState(false), docs = s.documents.filter((k) => k.dossier_id === d.id), lien = s.liens.find((l) => l.dossier_id === d.id && !l.coupe_le && l.expire_le > o.maintenant.toISOString());
  return <section className="bloc"><div className="titre"><h2>Papiers reçus</h2><button disabled={d.statut === 'clos'} onClick={() => setNeuf(true)}><Icone nom="lien" /> {lien ? 'Refaire un lien' : 'Envoyer un lien de dépôt'}</button></div>
    {lien && d.statut === 'actif' && <p className="rangee"><span>Lien actif jusqu&apos;au {dateLongue(jourParis(lien.expire_le))}.</span><button className="discret" onClick={() => void couper(d, s.charger, o.dire)}>Couper le lien</button></p>}
    {docs.length ? <ListePapiers d={d} docs={docs} /> : <Vide>Aucun papier reçu.</Vide>}{neuf && <NouveauLien d={d} fermer={() => setNeuf(false)} />}</section>;
}

'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Etiquette, Icone, Vide, type Ton } from '@/composants/base';
import { Colonnes } from '@/composants/colonnes';
import { RESULTATS } from '@/composants/fiche';
import { Groupe } from '@/composants/groupe';
import { Importer } from '@/composants/importer';
import { useOutil } from '@/composants/outil';
import { blocageSms, dateCourte, ilYa, jourParis } from '@/lib/dates';
import { normaliser } from '@/lib/import';
import { majuscule, nomPrescripteur } from '@/lib/messages';
import { COMPTEURS, type Compteur, type Etat } from '@/lib/relance';
import { estMobile } from '@/lib/telephone';
import type { Candidat, Contact } from '@/lib/types';

const TON: Record<Compteur, Ton> = { a_contacter: 'gris', en_attente: 'bleu', a_relancer: 'orange', prescripteur: 'orange', confirme: 'vert' };

function resume(l: Contact[], maintenant: Date): { ton: Ton; icone: string; mot: string; detail: string } | null {
  const v = l.filter((k) => !k.annule_le), der = v.at(-1);
  if (!der) return null;
  const essais = v.filter((k) => k.sens === 'sortant'), nb = essais.length;
  const unite = der.canal === 'appel' ? 'appel' : 'envoi';
  const detail = `${nb > 0 ? `${nb} ${unite}${nb > 1 ? 's' : ''}, ` : ''}${ilYa(der.quand, maintenant)}`;
  if (der.sens === 'entrant') return { ton: der.resultat === 'non' ? 'orange' : 'vert', icone: 'retour', mot: RESULTATS[der.resultat ?? 'autre'], detail };
  if (der.canal === 'appel') return der.resultat === 'ne_repond_pas' ? { ton: 'orange', icone: 'non', mot: 'Pas de réponse', detail } : { ton: 'vert', icone: 'ok', mot: RESULTATS[der.resultat ?? ''] ?? 'Appelé', detail };
  const mot = { en_cours: 'En cours', envoye: 'Envoyé', recu: 'Reçu', echec: 'Échec' }[der.statut_envoi ?? 'envoye'];
  return { ton: der.statut_envoi === 'echec' ? 'rouge' : 'bleu', icone: der.statut_envoi === 'echec' ? 'alerte' : der.canal, mot: der.canal === 'mail' ? `Mail ${mot.toLowerCase()}` : mot, detail };
}

export default function TableauDeBord() {
  const o = useOutil(), route = useRouter(), cherche = useRef<HTMLInputElement>(null);
  const [compteur, setCompteur] = useState<Compteur | null>(null), [q, setQ] = useState(''), [canal, setCanal] = useState(''), [structure, setStructure] = useState(''), [jour, setJour] = useState(''), [charge, setCharge] = useState(''), [retard, setRetard] = useState(false);
  const [vue, setVue] = useState<'liste' | 'colonnes'>(() => (localStorage.getItem('triptik-vue') === 'colonnes' ? 'colonnes' : 'liste')), [choisis, setChoisis] = useState(new Set<string>()), [groupe, setGroupe] = useState<{ ids: string[]; quoi: 'candidat' | 'prescripteur' } | null>(null);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); cherche.current?.focus(); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);

  const actifs = useMemo(() => [...o.candidats.values()].filter((c) => o.etats.get(c.id)?.compteur), [o.candidats, o.etats]);
  const total = (k: Compteur) => actifs.filter((c) => o.etats.get(c.id)!.compteur === k).length;
  const structureDe = (c: Candidat) => o.prescripteurs.get(c.prescripteur_id ?? '')?.structure ?? '';
  const jourEval = (c: Candidat) => { const x = o.creneaux.find((k) => k.id === c.creneau_id); return x ? jourParis(x.debut) : ''; };
  const rang = (e: Etat) => (e.du && e.retard > 0 ? 0 : e.du && e.compteur !== 'a_contacter' ? 1 : e.compteur === 'a_contacter' ? 2 : e.action ? 3 : 4);
  const liste = useMemo(() => {
    const mots = normaliser(q).split(' ').filter(Boolean), chiffres = q.replace(/\D/g, '').replace(/^0/, '');
    return actifs.filter((c) => {
      const e = o.etats.get(c.id)!;
      if (compteur && e.compteur !== compteur) return false;
      if (retard && !(e.du && e.retard > 0)) return false;
      if (canal && (canal === 'prescripteur' ? e.action?.cible !== 'prescripteur' : !(e.action?.cible === 'candidat' && e.action.canal === canal))) return false;
      if (structure && structureDe(c) !== structure) return false;
      if (jour && jourEval(c) !== jour) return false;
      if (charge && (charge === 'aucun' ? c.responsable_id !== null : c.responsable_id !== charge)) return false;
      if (!mots.length) return true;
      const t = normaliser(`${c.prenom} ${c.nom} ${c.ville} ${structureDe(c)} ${nomPrescripteur(o.prescripteurs.get(c.prescripteur_id ?? ''))}`);
      return mots.every((m) => t.includes(m)) || (chiffres.length > 3 && c.telephone.includes(chiffres));
    }).sort((a, b) => { const x = o.etats.get(a.id)!, y = o.etats.get(b.id)!; return rang(x) - rang(y) || y.retard - x.retard || (x.echeance ?? '9').localeCompare(y.echeance ?? '9') || a.nom.localeCompare(b.nom); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actifs, o.etats, o.prescripteurs, o.creneaux, compteur, q, canal, structure, jour, charge, retard]);

  // Évalués et intégrés : visibles dans les colonnes, sauf si un filtre de relance est posé.
  const apres = compteur || retard || canal || charge ? [] : [...o.candidats.values()].filter((c) => ['evalue', 'liste_attente', 'integre'].includes(c.etape) && (!structure || structureDe(c) === structure) && (!jour || jourEval(c) === jour) && normaliser(q).split(' ').filter(Boolean).every((m) => normaliser(`${c.prenom} ${c.nom} ${c.ville} ${structureDe(c)}`).includes(m))).sort((a, b) => a.nom.localeCompare(b.nom));
  if (o.candidats.size === 0) return <main id="contenu"><Importer /></main>;
  const uniques = (l: string[]) => [...new Set(l.filter(Boolean))].sort();
  const sortis = [...o.candidats.values()].filter((c) => c.etape === 'sorti').length, integres = [...o.candidats.values()].filter((c) => c.etape === 'integre').length, places = o.session.places_a11 + o.session.places_a1;
  const reponses = [...o.annonces.values()].filter((a) => a.candidat === 'attente' || a.candidat === 'a_relancer').length, annoncer = [...o.annonces.values()].filter((a) => a.candidat === 'a_envoyer').length;
  // Prescripteurs qui ont plusieurs candidats sans réponse : un seul mail.
  const parPresc = new Map<string, string[]>();
  for (const c of actifs) { const e = o.etats.get(c.id)!; if (e.du && e.compteur === 'prescripteur' && e.action?.type === 'message' && c.prescripteur_id && c.etape !== 'attente_prescripteur') parPresc.set(c.prescripteur_id, [...(parPresc.get(c.prescripteur_id) ?? []), c.id]); }
  const regroupes = [...parPresc].filter(([p, l]) => l.length > 1 && o.prescripteurs.get(p)?.email);

  function agirSur(c: Candidat, e: Etat) {
    const a = e.action;
    if (!a) return;
    if (a.type === 'sortie') return o.sortir(c.id);
    if (a.type === 'presence') return route.push('/evaluations');
    if (a.type === 'appel') return a.cible === 'candidat' ? route.push(`/appel?c=${c.id}`) : o.appelerPrescripteur(c.id);
    o.ecrire({ candidats: [c.id], cible: a.cible, canal: a.canal as 'sms' | 'mail', modele: a.modele! });
  }
  const changerVue = (v: 'liste' | 'colonnes') => { setVue(v); setChoisis(new Set()); try { localStorage.setItem('triptik-vue', v); } catch {} };
  const visibles = liste.map((c) => c.id), coches = visibles.filter((i) => choisis.has(i));
  const cocher = (id: string) => setChoisis((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const filtre = canal || structure || jour || charge || retard || q || compteur;

  return (
    <main id="contenu" className="tableau">
      <h1 className="invisible">Tableau de bord des contacts</h1>
      <section className="compteurs" aria-label="Compteurs">
        {COMPTEURS.map(({ cle, nom }) => <button key={cle} data-compteur={cle} className={`compteur ${TON[cle]}`} aria-pressed={compteur === cle} onClick={() => setCompteur(compteur === cle ? null : cle)}><b>{total(cle)}</b><span>{nom}</span></button>)}
        <dl className="totaux"><div><dt>En contact</dt><dd data-test="total">{actifs.length}</dd></div><div><dt>Sorties</dt><dd data-test="sortis">{sortis}</dd></div><div><dt>Places prises</dt><dd>{integres} / {places}</dd></div></dl>
      </section>
      {(annoncer > 0 || reponses > 0) && <Link href="/resultats" className="bandeau bleu">{annoncer > 0 && `${annoncer} résultat${annoncer > 1 ? 's' : ''} à annoncer. `}{reponses > 0 && `${reponses} réponse${reponses > 1 ? 's' : ''} attendue${reponses > 1 ? 's' : ''} après l'annonce.`} <u>Ouvrir</u></Link>}
      {regroupes.map(([p, l]) => <div key={p} className="bandeau orange"><span>{nomPrescripteur(o.prescripteurs.get(p))} a {l.length} candidats sans réponse.</span><button onClick={() => setGroupe({ ids: l, quoi: 'prescripteur' })}>Écrire un seul mail</button></div>)}
      <section className="filtres" aria-label="Filtres">
        {coches.length ? <><strong>{coches.length} choisi{coches.length > 1 ? 's' : ''}</strong><button className="principal" onClick={() => setGroupe({ ids: coches, quoi: 'candidat' })}>Relancer par SMS</button><button onClick={() => setGroupe({ ids: coches, quoi: 'prescripteur' })}>Relancer les prescripteurs</button><button className="discret" onClick={() => setChoisis(new Set())}>Tout décocher</button></> : <>
          <label className="recherche"><Icone nom="loupe" /><span className="invisible">Rechercher</span><input ref={cherche} type="search" placeholder="Nom, ville, numéro" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <select aria-label="Action à faire" value={canal} onChange={(e) => setCanal(e.target.value)}><option value="">Actions</option><option value="appel">Appeler</option><option value="sms">Écrire un SMS</option><option value="mail">Écrire un mail</option><option value="prescripteur">Voir le prescripteur</option></select>
          <select aria-label="Structure" value={structure} onChange={(e) => setStructure(e.target.value)}><option value="">Structures</option>{uniques(actifs.map(structureDe)).map((s) => <option key={s}>{s}</option>)}</select>
          <select aria-label="Date d'évaluation" value={jour} onChange={(e) => setJour(e.target.value)}><option value="">Dates</option>{uniques(actifs.map(jourEval)).map((s) => <option key={s} value={s}>{dateCourte(s)}</option>)}</select>
          <select aria-label="Personne en charge" value={charge} onChange={(e) => setCharge(e.target.value)}><option value="">Équipe</option><option value="aucun">Sans personne</option>{o.profils.filter((p) => p.role !== 'formateur').map((p) => <option key={p.id} value={p.id}>{p.prenom}</option>)}</select>
          <button aria-pressed={retard} onClick={() => setRetard(!retard)}>En retard</button>
          {filtre ? <button className="discret" onClick={() => { setCompteur(null); setQ(''); setCanal(''); setStructure(''); setJour(''); setCharge(''); setRetard(false); }}>Effacer</button> : null}
          <Link className="bouton pousse" href="/import">Importer</Link>
          <div className="segments" role="group" aria-label="Affichage"><button aria-pressed={vue === 'liste'} onClick={() => changerVue('liste')}>Liste</button><button aria-pressed={vue === 'colonnes'} onClick={() => changerVue('colonnes')}>Colonnes</button></div></>}
      </section>
      {vue === 'colonnes' ? <Colonnes liste={liste} suite={apres} agirSur={agirSur} /> : <div className="cadre-table"><table className="contacts">
        <thead><tr><th className="c"><input type="checkbox" aria-label="Tout cocher" checked={visibles.length > 0 && coches.length === visibles.length} onChange={() => setChoisis(coches.length === visibles.length ? new Set() : new Set(visibles))} /></th><th>Candidat</th><th>Téléphone</th><th>SMS</th><th>Prescripteur</th><th>Prochaine action</th></tr></thead>
        <tbody>{liste.map((c) => {
          const e = o.etats.get(c.id)!, ks = o.contactsDe(c.id), cand = ks.filter((k) => k.cible === 'candidat'), p = o.prescripteurs.get(c.prescripteur_id ?? '');
          const tel = resume(cand.filter((k) => k.canal === 'appel'), o.maintenant), sms = resume(cand.filter((k) => k.canal !== 'appel'), o.maintenant), pr = resume(ks.filter((k) => k.cible === 'prescripteur'), o.maintenant);
          const qui = o.presents.get(c.id), nom = `${majuscule(c.prenom)} ${majuscule(c.nom)}`, bloque = e.action?.canal === 'sms' && e.du ? blocageSms(o.maintenant) : null;
          const cellule = (r: ReturnType<typeof resume>, vide: string) => r ? <><Etiquette ton={r.ton} icone={r.icone}>{r.mot}</Etiquette><small>{r.detail}</small></> : <Etiquette ton="gris" icone="rien">{vide}</Etiquette>;
          return (
            <tr key={c.id} className={qui ? 'occupee' : ''} data-compteur={e.compteur!}>
              <td className="c"><input type="checkbox" aria-label={`Choisir ${nom}`} checked={choisis.has(c.id)} onChange={() => cocher(c.id)} /></td>
              <td><button className="nom" onClick={() => o.ouvrirFiche(c.id)} title="Ouvrir la fiche et l'historique"><strong>{nom}</strong><small>{qui ? <em>{qui} est sur cette fiche</em> : majuscule(c.ville) || 'Ville non précisée'}</small></button></td>
              <td data-nom="Téléphone"><button className="cellule" disabled={!c.telephone} onClick={() => route.push(`/appel?c=${c.id}`)} aria-label={`Appeler ${nom}`}>{c.telephone ? cellule(tel, 'Pas appelé') : <Etiquette ton="gris" icone="non">Pas de numéro</Etiquette>}</button></td>
              <td data-nom="SMS"><button className="cellule" disabled={!estMobile(c.telephone) && !c.email} onClick={() => o.ecrire({ candidats: [c.id], cible: 'candidat', modele: e.action?.cible === 'candidat' && e.action.modele ? e.action.modele : c.etape === 'convoque' ? 'convocation' : 'relance' })} aria-label={`Écrire à ${nom}`}>{estMobile(c.telephone) || c.email || sms ? cellule(sms, estMobile(c.telephone) ? 'Aucun SMS' : 'Mail seulement') : <Etiquette ton="gris" icone="non">{c.telephone ? 'Numéro fixe' : 'Impossible'}</Etiquette>}</button></td>
              <td data-nom="Prescripteur"><button className="cellule" disabled={!p} onClick={() => p?.email || estMobile(p?.telephone ?? '') ? o.ecrire({ candidats: [c.id], cible: 'prescripteur', canal: p?.email ? 'mail' : 'sms', modele: e.action?.cible === 'prescripteur' && e.action.modele ? e.action.modele : 'prescripteur_question' }) : o.appelerPrescripteur(c.id)} aria-label={`Contacter le prescripteur de ${nom}`}>{p ? cellule(pr, 'Pas contacté') : <Etiquette ton="gris" icone="non">Non renseigné</Etiquette>}</button></td>
              <td data-nom="Prochaine action"><div className="prochaine">
                {e.action ? <button className={e.du ? (e.retard > 0 ? 'action rouge' : e.compteur === 'a_contacter' ? 'action gris' : e.compteur === 'confirme' ? 'action vert' : 'action orange') : 'action bleu'} onClick={() => agirSur(c, e)}><Icone nom={e.action.type === 'sortie' || e.action.type === 'presence' ? 'personne' : e.action.canal} />{e.action.libelle}</button> : null}
                <span className="raison">{e.raison}{e.retard > 0 ? <strong className="retard">en retard de {e.retard} jour{e.retard > 1 ? 's' : ''}</strong> : e.echeance && !(e.du && e.compteur !== 'a_contacter') ? <small>{e.du ? `avant le ${dateCourte(e.echeance)}` : `le ${dateCourte(e.echeance)}`}</small> : bloque ? <small>{bloque}</small> : e.du ? <small>aujourd&apos;hui</small> : null}</span>
              </div></td>
            </tr>);
        })}</tbody></table>
        {!liste.length && <Vide>{actifs.length ? 'Personne ne correspond à ces filtres.' : 'Plus personne à contacter pour cette session.'}</Vide>}</div>}
      {groupe && <Groupe {...groupe} fermer={() => { setGroupe(null); setChoisis(new Set()); }} />}
    </main>);
}

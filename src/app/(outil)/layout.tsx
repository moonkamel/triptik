'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { AvisAgenda, BoutonAgenda, useAgenda } from '@/composants/agenda';
import { Barre } from '@/composants/barre';
import { Icone } from '@/composants/base';
import { FournisseurOutil, texteErreur, useOutil } from '@/composants/outil';
import { FournisseurSuivi } from '@/composants/suivi/etat';
import { jourParis, plusJours, dateLongue } from '@/lib/dates';
import { sb } from '@/lib/supabase';
import type { Profil } from '@/lib/types';

const DELAI = 30 * 60000, CLE = 'triptik-activite';
async function deconnecter() { try { await sb.auth.signOut({ scope: 'local' }); } finally { localStorage.removeItem(CLE); location.assign('/connexion'); } }

/** Déconnexion après 30 minutes sans activité, tous onglets confondus. */
function useInactivite() {
  const [bientot, setBientot] = useState(false);
  useEffect(() => {
    let ecrit = 0;
    const lu = () => Number(localStorage.getItem(CLE) ?? 0);
    if (lu() && Date.now() - lu() > DELAI) { void deconnecter(); return; }
    const noter = () => { if (Date.now() - ecrit > 5000) { ecrit = Date.now(); localStorage.setItem(CLE, String(ecrit)); setBientot(false); } };
    noter();
    const i = setInterval(() => { const a = Date.now() - lu(); if (a > DELAI) void deconnecter(); else setBientot(a > DELAI - 120000); }, 5000);
    const ev = ['pointerdown', 'keydown', 'scroll'] as const;
    ev.forEach((e) => addEventListener(e, noter, { passive: true, capture: true }));
    return () => { clearInterval(i); ev.forEach((e) => removeEventListener(e, noter, { capture: true })); };
  }, []);
  return bientot;
}

export default function Cadre({ children }: { children: ReactNode }) {
  const [moi, setMoi] = useState<Profil | null>(null), route = useRouter(), bientot = useInactivite();
  useEffect(() => { void (async () => {
    const { data } = await sb.auth.getClaims();
    if (!data) return route.replace('/connexion');
    const { data: p } = await sb.from('profils').select('id, prenom, role, actif').eq('id', data.claims.sub).maybeSingle();
    if (p) setMoi(p as Profil); else void deconnecter();
  })(); }, [route]);
  if (!moi) return <main className="centre"><p role="status">Chargement…</p></main>;
  const alerte = bientot && <div className="bandeau orange" role="alert">Sans activité, vous serez déconnecté(e) dans moins de 2 minutes. Cliquez n&apos;importe où pour rester.</div>;
  return <FournisseurOutil moi={moi}>{moi.role === 'accompagnement' ? <FournisseurSuivi><Coque alerte={alerte}>{children}</Coque></FournisseurSuivi> : <Coque alerte={alerte}>{children}</Coque>}</FournisseurOutil>;
}

/** Adresse, nom, nom court pour le téléphone, icône, nombre à faire. */
type Lien = [string, string, string, string, number?];
const SUIVI: Lien[] = [['/suivi', 'Ma journée', 'Journée', 'journee'], ['/suivi/demandes', 'Demandes', 'Demandes', 'envoi'], ['/suivi/semaine', 'Ma semaine', 'Semaine', 'calendrier'], ['/suivi/personnes', 'Personnes', 'Personnes', 'groupe'], ['/suivi/demarches', 'Guides', 'Guides', 'dossiers'], ['/suivi/documents', 'Documents', 'Documents', 'document'], ['/suivi/annuaire', 'Portails et contacts', 'Contacts', 'annuaire']];
function Coque({ alerte, children }: { alerte: ReactNode; children: ReactNode }) {
  const o = useOutil(), ici = usePathname(), route = useRouter(), [plus, setPlus] = useState(false);
  const agenda = useAgenda();
  const sf = [...o.salesforce.values()].filter((l) => !l.fait_le).length;
  const an = [...o.annonces.values()].filter((a) => a.candidat === 'a_envoyer' || a.candidat === 'a_relancer' || a.prescripteur === 'a_envoyer').length;
  const suivi = ici.startsWith('/suivi'), justine = o.moi.role === 'accompagnement';
  const recrutement: Lien[] = o.gere
    ? [['/', 'Tableau de bord', 'Tableau', 'tableau'], ['/appel', 'Appels', 'Appels', 'appel'], ['/evaluations', 'Évaluations', 'Évaluations', 'evaluation'], ['/comite', 'Comité', 'Comité', 'cible'], ['/prescripteurs', 'Prescripteurs', 'Prescripteurs', 'groupe'], ['/resultats', 'Résultats', 'Résultats', 'envoi', an], ['/salesforce', 'Salesforce', 'Salesforce', 'nuage', sf], ['/bilan', 'Bilan', 'Bilan', 'barres'], ...(o.admin ? [['/suivi', 'Suivi', 'Suivi', 'dossiers'], ['/reglages', 'Réglages', 'Réglages', 'reglages']] as Lien[] : [])]
    : [['/evaluations', 'Évaluations', 'Évaluations', 'evaluation'], ['/comite', 'Comité', 'Comité', 'cible']];
  const liens = suivi && justine ? SUIVI : recrutement, pages = [...liens, ...(justine ? (suivi ? recrutement : SUIVI) : [])].map(([url, nom, , icone]) => ({ url, nom, icone }));
  const permis = liens.some(([h]) => h === ici) || (o.gere && ici === '/import') || (justine && suivi);
  useEffect(() => { setPlus(false); }, [ici]);
  useEffect(() => { if (!permis) route.replace(o.gere ? '/' : '/evaluations'); }, [permis, o.gere, route]);
  const auj = jourParis(o.maintenant), aPurger = o.sessions.find((s) => !s.purgee_le && plusJours(s.date_fin, s.delais.purge_apres) <= auj);
  const avancer = async (n: number) => { const { error } = await sb.rpc('regler_horloge', { p_jours: n }); if (error) o.dire(texteErreur(error.message), { erreur: true }); else await o.recharger(); };
  return (
    <div className="outil">
      <a className="evitement" href="#contenu">Aller au contenu</a>
      <header className={plus ? 'entete deplie' : 'entete'} onKeyDown={(e) => { if (e.key === 'Escape') setPlus(false); }}><span className="marque">Triptik<i aria-hidden="true" /></span>
        {justine && <nav className="espaces" aria-label="Espaces"><Link href="/" aria-current={suivi ? undefined : 'true'}>Recrutement</Link><Link href="/suivi" aria-current={suivi ? 'true' : undefined}>Suivi social</Link></nav>}
        <nav className="menu" aria-label="Menu principal">{liens.map(([h, n, court, ic, nb]) => <Link key={h} href={h} aria-current={ici === h || (h === '/suivi/personnes' && ici === '/suivi/dossier') || (h === '/suivi/demandes' && ici === '/suivi/demande') ? 'page' : undefined}><Icone nom={ic} taille={20} /><span className="long">{n}</span><span className="court">{court}</span>{nb ? <b aria-label={`${nb} à faire`}>{nb}</b> : null}</Link>)}
          <button className="plus" aria-expanded={plus} onClick={() => setPlus(!plus)}><Icone nom={plus ? 'non' : 'plus'} taille={20} />{plus ? 'Fermer' : 'Plus'}</button></nav>
        <span className="moi">{o.moi.prenom}<BoutonAgenda a={agenda} /><button className="discret" onClick={() => void deconnecter()}><Icone nom="sortie" /> Se déconnecter</button></span></header>
      <div className="page">
        {alerte}
        <AvisAgenda a={agenda} />
        {o.test && <div className="bandeau test"><strong>Version de test, données fictives.</strong> <span>Nous sommes le {dateLongue(auj)}.</span>
          <button onClick={() => avancer(o.decalage + 1)}>Avancer d&apos;un jour</button><label>Aller au <input type="date" value={auj} onChange={(e) => { if (e.target.value > '2026') void avancer(Math.round((Date.parse(e.target.value) - Date.parse(jourParis(new Date()))) / 864e5)); }} /></label>{o.decalage !== 0 && <button onClick={() => avancer(0)}>Revenir à aujourd&apos;hui</button>}</div>}
        {aPurger && o.gere && <div className="bandeau orange" role="alert">La {aPurger.nom.toLowerCase()} est terminée : ses données personnelles sont à supprimer.{o.admin ? <Link href="/reglages#donnees">Ouvrir</Link> : ' Prévenez Tarik.'}</div>}
        <div className="haut-page"><Barre pages={pages} /></div>
        {children}
      </div>
    </div>
  );
}

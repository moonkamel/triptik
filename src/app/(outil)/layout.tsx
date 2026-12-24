'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { FournisseurOutil, texteErreur, useOutil } from '@/composants/outil';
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
  return <FournisseurOutil moi={moi}>{bientot && <div className="bandeau orange" role="alert">Sans activité, vous serez déconnecté(e) dans moins de 2 minutes. Cliquez n&apos;importe où pour rester.</div>}<Entete />{children}</FournisseurOutil>;
}

function Entete() {
  const o = useOutil(), ici = usePathname(), route = useRouter();
  const sf = [...o.salesforce.values()].filter((l) => !l.fait_le).length;
  const an = [...o.annonces.values()].filter((a) => a.candidat === 'a_envoyer' || a.candidat === 'a_relancer' || a.prescripteur === 'a_envoyer').length;
  const suivi = ici.startsWith('/suivi'), justine = o.moi.role === 'accompagnement';
  const liens: [string, string, number?][] = suivi && justine
    ? [['/suivi', 'Ma journée'], ['/suivi/personnes', 'Personnes'], ['/suivi/demarches', 'Démarches'], ['/suivi/documents', 'Documents'], ['/suivi/annuaire', 'Portails et contacts']]
    : o.gere
    ? [['/', 'Tableau de bord'], ['/appel', 'Appels'], ['/prescripteurs', 'Prescripteurs'], ['/evaluations', 'Évaluations'], ['/comite', 'Comité'], ['/resultats', 'Résultats', an], ['/salesforce', 'Salesforce', sf], ['/bilan', 'Bilan'], ...(o.admin ? [['/suivi', 'Suivi'], ['/reglages', 'Réglages']] as [string, string][] : [])]
    : [['/evaluations', 'Évaluations'], ['/comite', 'Comité']];
  const permis = liens.some(([h]) => h === ici) || (o.gere && ici === '/import') || (justine && suivi);
  useEffect(() => { if (!permis) route.replace(o.gere ? '/' : '/evaluations'); }, [permis, o.gere, route]);
  const auj = jourParis(o.maintenant), aPurger = o.sessions.find((s) => !s.purgee_le && plusJours(s.date_fin, s.delais.purge_apres) <= auj);
  const avancer = async (n: number) => { const { error } = await sb.rpc('regler_horloge', { p_jours: n }); if (error) o.dire(texteErreur(error.message), { erreur: true }); else await o.recharger(); };
  return (
    <>
      <a className="evitement" href="#contenu">Aller au contenu</a>
      {o.test && <div className="bandeau test"><strong>Version de test, données fictives.</strong> <span>Nous sommes le {dateLongue(auj)}.</span>
        <button onClick={() => avancer(o.decalage + 1)}>Avancer d&apos;un jour</button><label>Aller au <input type="date" value={auj} onChange={(e) => { if (e.target.value > '2026') void avancer(Math.round((Date.parse(e.target.value) - Date.parse(jourParis(new Date()))) / 864e5)); }} /></label>{o.decalage !== 0 && <button onClick={() => avancer(0)}>Revenir à aujourd&apos;hui</button>}</div>}
      {aPurger && o.gere && <div className="bandeau orange" role="alert">La {aPurger.nom.toLowerCase()} est terminée : ses données personnelles sont à supprimer.{o.admin ? <Link href="/reglages#donnees">Ouvrir</Link> : ' Prévenez Tarik.'}</div>}
      <header className="entete"><span className="marque">Triptik<i aria-hidden="true" /></span>
        {justine && <nav className="espaces" aria-label="Espaces"><Link href="/" aria-current={suivi ? undefined : 'true'}>Recrutement</Link><Link href="/suivi" aria-current={suivi ? 'true' : undefined}>Suivi social</Link></nav>}
        <nav aria-label="Menu principal">{liens.map(([h, n, nb]) => <Link key={h} href={h} aria-current={ici === h || (h === '/suivi/personnes' && ici === '/suivi/dossier') ? 'page' : undefined}>{n}{nb ? <b aria-label={`${nb} à faire`}>{nb}</b> : null}</Link>)}</nav>
        <span className="moi">{o.moi.prenom}<button className="discret" onClick={() => void deconnecter()}>Se déconnecter</button></span></header>
    </>
  );
}

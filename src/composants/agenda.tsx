'use client';
// Lien avec Google Agenda. Tout passe par notre serveur : le navigateur ne reçoit jamais l'accès Google.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { dateLongue, heure } from '@/lib/dates';
import { Boite, Icone } from './base';
import { useOutil } from './outil';
import { nomDe } from './suivi/elements';
import { useSuiviOuRien } from './suivi/etat';
import { PrevenirReport } from './suivi/prevenir';

interface Etat { configure: boolean; relie?: boolean; aRelier?: boolean; maj?: string | null }
interface Bilan { deplaces: { id: string; avant: string }[]; absents: string[]; change: boolean; reste: boolean }
const AUTO = 5 * 60000;
async function demander<T>(corps: object): Promise<{ ok: boolean; erreur?: string; data?: T }> {
  try { const r = await fetch('/api/agenda', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }), j = await r.json(); return r.ok ? { ok: true, data: j } : { ok: false, erreur: j.erreur }; } catch { return { ok: false }; }
}
export function useAgenda() {
  const o = useOutil(), s = useSuiviOuRien(), [etat, setEtat] = useState<Etat>({ configure: false }), [bilan, setBilan] = useState<Bilan | null>(null), [occupe, setOccupe] = useState(false), [panne, setPanne] = useState(false), enCours = useRef(false), encore = useRef(false), charger = s?.charger, { dire } = o;
  const lire = useCallback(async () => { const r = await demander<Etat>({ action: 'etat' }); if (r.data) setEtat(r.data); }, []);
  const synchroniser = useCallback(async (remettre?: string[]): Promise<boolean> => {
    if (enCours.current) { if (!remettre) { encore.current = true; return true; } while (enCours.current) await new Promise((f) => setTimeout(f, 100)); }
    enCours.current = true; setOccupe(true); let ok = false;
    try {
      for (let tour = 0; tour < 20; tour++) {
        const r = await demander<Bilan>({ action: 'synchroniser', ...(remettre && { remettre }) }); ok = r.ok; remettre = undefined;
        if (!r.data) { if (r.erreur === 'A_RELIER') setEtat((e) => ({ ...e, relie: false, aRelier: true })); setPanne(r.erreur !== 'A_RELIER'); break; }
        setPanne(false); if (r.data.change) await charger?.(); setBilan(r.data);
        if (!r.data.reste && !encore.current) { setEtat((e) => ({ ...e, maj: new Date().toISOString() })); break; }
        encore.current = false;
      }
    } finally { enCours.current = false; encore.current = false; setOccupe(false); }
    return ok;
  }, [charger]);
  useEffect(() => {
    void lire(); const r = location.hash.match(/^#agenda=(relie|refuse|erreur)$/)?.[1]; if (!r) return;
    history.replaceState(null, '', location.pathname);
    dire(r === 'relie' ? 'Google Agenda est relié.' : r === 'refuse' ? "Vous n'avez pas donné l'accès. Rien n'a été relié." : "Le lien avec Google n'a pas abouti. Recommencez, et cochez la case demandée par Google.", { erreur: r !== 'relie' });
  }, [lire, dire]);
  // Chaque changement de rendez-vous ou de créneau part vers Google une seconde plus tard.
  const trace = useMemo(() => [...(s?.evenements ?? []).filter((e) => e.type === 'rdv').map((e) => e.id + e.version), ...(s?.dossiers ?? []).map((d) => d.id + d.prenom), ...o.creneaux.map((c) => c.id + c.debut)].sort().join(), [s?.evenements, s?.dossiers, o.creneaux]), pret = !!etat.relie && (!s || s.pret);
  useEffect(() => { if (!pret) return; const i = setTimeout(() => void synchroniser(), 1000); return () => clearTimeout(i); }, [pret, trace, synchroniser]);
  useEffect(() => {
    if (!pret) return; const f = () => { if (document.visibilityState === 'visible') void synchroniser(); }, i = setInterval(f, AUTO);
    document.addEventListener('visibilitychange', f); return () => { clearInterval(i); document.removeEventListener('visibilitychange', f); };
  }, [pret, synchroniser]);
  const relier = async () => { const r = await demander<{ lien: string }>({ action: 'relier' }); if (r.data) location.assign(r.data.lien); else dire("Le lien avec Google n'a pas abouti. Recommencez dans un moment.", { erreur: true }); };
  const delier = async () => { const r = await demander<{ efface: boolean }>({ action: 'delier' }); if (!r.data) return dire("L'action n'a pas abouti. Vérifiez la connexion puis recommencez.", { erreur: true }); setBilan(null); setPanne(false); await lire(); dire(r.data.efface ? "Google Agenda n'est plus relié. L'agenda « Triptik » est effacé." : "Google Agenda n'est plus relié. Supprimez vous-même l'agenda « Triptik » dans Google.", { erreur: !r.data.efface }); };
  const vu = async (id: string) => { setBilan((b) => b && { ...b, deplaces: b.deplaces.filter((x) => x.id !== id) }); await demander({ action: 'vu', id }); };
  return { etat, bilan, occupe, panne, synchroniser, relier, delier, vu };
}
type Agenda = ReturnType<typeof useAgenda>;

export function BoutonAgenda({ a }: { a: Agenda }) {
  const o = useOutil(), [ouvert, setOuvert] = useState(false), [sur, setSur] = useState(false), [occupe, setOccupe] = useState(false), suivi = o.moi.role === 'accompagnement', { etat } = a;
  if (!etat.configure) return null;
  const fermer = () => { setOuvert(false); setSur(false); }, faire = async (f: () => Promise<unknown>) => { setOccupe(true); await f(); setOccupe(false); };
  return <><button className="discret" onClick={() => setOuvert(true)}><Icone nom="calendrier" /> Google Agenda{etat.aRelier || a.panne ? <Icone nom="alerte" /> : etat.relie ? <Icone nom="ok" /> : null}<span className="invisible">{etat.aRelier ? ', à relier de nouveau' : a.panne ? ', pas à jour' : etat.relie ? ', relié' : ', pas relié'}</span></button>
    {ouvert && createPortal(<Boite titre="Google Agenda" fermer={fermer}>
      {etat.relie ? <>
        <p role="status">{a.occupe ? 'Mise à jour en cours…' : a.panne ? "Google ne répond pas. L'outil réessaiera tout seul." : etat.maj ? `À jour à ${heure(new Date(etat.maj))}.` : 'Relié.'}</p>
        <p>{suivi ? "Vos rendez-vous et les créneaux d'évaluation" : "Les créneaux d'évaluation"} sont dans l&apos;agenda « Triptik » de votre compte Google. Ne le partagez pas.</p>
        {suivi && <p>Vous pouvez y déplacer un rendez-vous : Triptik suit. Pour en créer un, passez par Triptik.</p>}
        {sur ? <footer><span className="question">Effacer l&apos;agenda « Triptik » de Google et retirer l&apos;accès ?</span><button onClick={() => setSur(false)}>Non</button><button className="principal" disabled={occupe} onClick={() => void faire(async () => { await a.delier(); fermer(); })}>Oui, retirer</button></footer>
          : <footer><button className="discret" onClick={() => setSur(true)}>Ne plus relier</button><button className="principal" disabled={a.occupe} onClick={() => void a.synchroniser()}>Mettre à jour</button></footer>}
      </> : <>
        {etat.aRelier && <p className="alerte"><Icone nom="alerte" /> Google a coupé le lien. Reliez votre agenda de nouveau.</p>}
        <p>Un agenda « Triptik » sera créé dans votre compte Google.</p>
        <ul><li>Ce que Google reçoit : {suivi ? "le prénom, le jour et l'heure de vos rendez-vous, et les créneaux d'évaluation" : "les créneaux d'évaluation, sans aucun nom"}.</li>{suivi && <li>Ce qui reste ici : le nom, le téléphone, les notes, les démarches.</li>}<li>Triptik ne voit pas vos autres agendas.</li></ul>
        <footer><button onClick={fermer}>Pas maintenant</button><button className="principal" disabled={occupe} onClick={() => void faire(a.relier)}>Relier mon agenda</button></footer>
      </>}</Boite>, document.body)}</>;
}
/** Ce qui a changé dans Google et qui demande une décision. Rien n'est supprimé ni envoyé sans la personne. */
export function AvisAgenda({ a }: { a: Agenda }) {
  const s = useSuiviOuRien(), [prevenir, setPrevenir] = useState<{ id: string; avant: string } | null>(null), [occupe, setOccupe] = useState(false);
  if (!s) return null;
  const trouver = (id: string) => { const e = s.evenements.find((x) => x.id === id), d = e && s.dossiers.find((x) => x.id === e.dossier_id); return e && d && !e.fait ? { e, d } : null; };
  const faire = async (f: () => Promise<unknown>) => { setOccupe(true); await f(); setOccupe(false); }, p = prevenir && trouver(prevenir.id);
  return <>{a.bilan?.deplaces.map((x) => { const t = trouver(x.id); return t && <div key={x.id} className="bandeau agenda" role="status"><Icone nom="calendrier" /><span><strong>{nomDe(t.d)}</strong> : rendez-vous déplacé dans Google au {dateLongue(t.e.quand)} à {heure(t.e.quand)}.</span><button onClick={() => setPrevenir(x)}>Prévenir</button><button onClick={() => void a.vu(x.id)}>C&apos;est vu</button></div>; })}
    {a.bilan?.absents.map((id) => { const t = trouver(id); return t && <div key={id} className="bandeau agenda" role="status"><Icone nom="alerte" /><span><strong>{nomDe(t.d)}</strong> : rendez-vous du {dateLongue(t.e.quand)} à {heure(t.e.quand)} supprimé dans Google.</span><button disabled={occupe} onClick={() => void faire(() => a.synchroniser([id]))}>Le remettre</button><button disabled={occupe} onClick={() => void faire(() => s.supprimer('suivi_evenements', id, 'Rendez-vous retiré'))}>Le retirer aussi</button></div>; })}
    {prevenir && p && <PrevenirReport e={{ ...p.e, quand: prevenir.avant, version: p.e.version - 1 }} d={p.d} quand={p.e.quand} fermer={() => { setPrevenir(null); void a.vu(prevenir.id); }} />}</>;
}

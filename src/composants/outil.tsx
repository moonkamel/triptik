'use client';
// État partagé de l'outil : données de la session, temps réel, actions et annulation.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { sb } from '@/lib/supabase';
import { calculerAnnonce, calculerEtat, type Annonce, type Etat } from '@/lib/relance';
import type { Candidat, Contact, Creneau, Evaluation, LigneSalesforce, Modele, Prescripteur, Profil, Session } from '@/lib/types';
import { Message, type DemandeMessage } from './message';
import { Fiche } from './fiche';
import { Sortie } from './sortie';
import { AppelPrescripteur } from './appel-prescripteur';

export const ERREURS: Record<string, string> = {
  CONFLIT: 'Cette fiche vient de changer. Elle est à jour maintenant : vérifiez puis recommencez.', CRENEAU_COMPLET: 'Ce créneau est complet. Choisissez-en un autre.',
  NE_PLUS_CONTACTER: 'Cette personne ne veut plus être contactée.', PAS_DE_MOBILE: "Ce numéro ne reçoit pas de SMS.", PAS_DE_DESTINATAIRE: "Il manque le numéro ou l'adresse mail.",
  MOTIF_MANQUANT: 'Choisissez un motif.', GROUPE_COMPLET: 'Un groupe dépasse le nombre de places.', NON_ANNULABLE: 'Cette action ne peut plus être annulée.',
  INTERDIT: "Votre compte n'a pas accès à cette action.", HORAIRE_SMS: 'Pas de SMS avant 9h, après 19h, le week-end ou un jour férié.', PAS_DE_PRESTATAIRE: "Aucun prestataire d'envoi n'est branché. Repassez en mode manuel dans les réglages.",
  VARIABLE_VIDE: 'Le message contient encore un champ vide.', TELEPHONE_INVALIDE: "Ce numéro n'est pas valide.", DONNEE_REFUSEE: 'Une donnée du fichier a été refusée.', SESSION_INCONNUE: "Aucune session n'est ouverte.",
  ACTION_IMPOSSIBLE: "Cette action n'est plus possible à cette étape.", COMPTE_EXISTANT: 'Un compte existe déjà avec cette adresse.', PROPRE_COMPTE: 'Vous ne pouvez pas modifier votre propre compte.', MODE_MANUEL: 'Le mode connecté est désactivé.',
};
export const texteErreur = (code?: string) => ERREURS[code ?? ''] ?? "L'action n'a pas abouti. Vérifiez la connexion puis recommencez.";

interface Donnees {
  sessions: Session[]; creneaux: Creneau[]; candidats: Map<string, Candidat>; contacts: Map<string, Contact>; prescripteurs: Map<string, Prescripteur>;
  evaluations: Map<string, Evaluation>; salesforce: Map<string, LigneSalesforce>; modeles: Modele[]; profils: Profil[]; test: boolean; decalage: number;
}
interface FicheRendue { candidat: Candidat; contacts: Contact[]; journal: number | null }
interface Outil extends Donnees {
  moi: Profil; session: Session; gere: boolean; admin: boolean; maintenant: Date;
  contactsDe: (id: string) => Contact[]; etats: Map<string, Etat>; annonces: Map<string, Annonce>; restantes: (c: Creneau) => number;
  presents: Map<string, string>; suivre: (id: string | null) => void;
  agir: (id: string, action: string, p?: object, silencieux?: boolean) => Promise<boolean>;
  annuler: (journal: number) => Promise<void>; integrer: (f: FicheRendue[]) => void;
  dire: (texte: string, o?: { erreur?: boolean; journal?: number | null; annuler?: () => void }) => void; recharger: () => Promise<void>;
  ecrire: (d: DemandeMessage) => void; ouvrirFiche: (id: string) => void; sortir: (id: string) => void; appelerPrescripteur: (id: string) => void;
  setEvaluation: (e: Evaluation) => void;
}
const Ctx = createContext<Outil | null>(null);
export const useOutil = () => useContext(Ctx)!;

const parId = <T extends { id: string }>(l: T[]) => new Map(l.map((x) => [x.id, x]));
/** Lit une table en entier, par pages de 1000 lignes. */
async function tout<T>(table: string, session: string): Promise<T[]> {
  const r: T[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sb.from(table).select('*').eq('session_id', session).order(table === 'evaluations' ? 'candidat_id' : 'id').range(i, i + 999);
    if (error) throw error;
    r.push(...(data as T[]));
    if (data.length < 1000) return r;
  }
}
export async function chargerSession(id: string) {
  const [candidats, contacts, prescripteurs, evaluations] = await Promise.all([tout<Candidat>('candidats', id), tout<Contact>('contacts', id), tout<Prescripteur>('prescripteurs', id), tout<Evaluation>('evaluations', id)]);
  return { candidats, contacts, prescripteurs, evaluations };
}
const jours = (s: string) => Number(s.match(/(-?\d+) days?/)?.[1] ?? 0);

async function charger(moi: Profil): Promise<Donnees> {
  const gere = moi.role !== 'formateur';
  const [s, p, e] = await Promise.all([sb.from('sessions').select('*').order('date_debut', { ascending: false }), sb.from('profils').select('id, prenom, role, actif').order('prenom'), sb.from('environnement').select('type, decalage').single()]);
  if (s.error || p.error || e.error) throw s.error ?? p.error ?? e.error;
  const sessions = s.data as Session[], id = (sessions.find((x) => x.active) ?? sessions[0]).id;
  const base = { sessions, profils: p.data as Profil[], test: e.data.type === 'test', decalage: jours(e.data.decalage) };
  const creneaux = (await sb.from('creneaux').select('*').eq('session_id', id).order('debut')).data as Creneau[];
  if (!gere) {
    const [c, ev] = await Promise.all([sb.rpc('candidats_convoques'), tout<Evaluation>('evaluations', id)]);
    if (c.error) throw c.error;
    return { ...base, creneaux, candidats: parId(c.data as Candidat[]), contacts: new Map(), prescripteurs: new Map(), salesforce: new Map(), modeles: [], evaluations: new Map(ev.map((x) => [x.candidat_id, x])) };
  }
  const [d, sf, m] = await Promise.all([chargerSession(id), tout<LigneSalesforce>('salesforce_lignes', id), sb.from('modeles').select('*').order('ordre')]);
  return { ...base, creneaux, candidats: parId(d.candidats), contacts: parId(d.contacts), prescripteurs: parId(d.prescripteurs), evaluations: new Map(d.evaluations.map((x) => [x.candidat_id, x])), salesforce: parId(sf), modeles: (m.data ?? []) as Modele[] };
}

export function FournisseurOutil({ moi, children }: { moi: Profil; children: ReactNode }) {
  const [d, setD] = useState<Donnees | null>(null);
  const [panne, setPanne] = useState(false);
  const [tic, setTic] = useState(() => Date.now());
  const [presents, setPresents] = useState<Map<string, string>>(new Map());
  const [toast, setToast] = useState<{ texte: string; erreur?: boolean; journal?: number | null; annuler?: () => void; cle: number } | null>(null);
  const [message, setMessage] = useState<DemandeMessage | null>(null);
  const [fiche, setFiche] = useState<string | null>(null);
  const [sortie, setSortie] = useState<string | null>(null);
  const [appelP, setAppelP] = useState<string | null>(null);
  const canal = useRef<RealtimeChannel | null>(null);
  const suivi = useRef<string | null>(null);
  const gere = moi.role !== 'formateur';

  const recharger = useCallback(async () => { try { setD(await charger(moi)); setPanne(false); } catch { setPanne(true); } }, [moi]);
  useEffect(() => { void recharger(); }, [recharger]);
  useEffect(() => { const i = setInterval(() => setTic(Date.now()), 30000); return () => clearInterval(i); }, []);
  useEffect(() => { if (!toast) return; const i = setTimeout(() => setToast(null), toast.journal || toast.annuler ? 12000 : 7000); return () => clearTimeout(i); }, [toast]);

  const sessionId = d ? (d.sessions.find((x) => x.active) ?? d.sessions[0]).id : null;
  // Temps réel. La base ne diffuse à chacun que ce qu'il a le droit de lire.
  useEffect(() => {
    if (!sessionId) return;
    let relance: ReturnType<typeof setTimeout> | undefined;
    const bientot = () => { clearTimeout(relance); relance = setTimeout(() => void recharger(), 400); };
    const c = sb.channel('donnees-' + sessionId);
    const f = `session_id=eq.${sessionId}`;
    if (gere) {
      const table = (t: string, k: 'candidats' | 'contacts' | 'prescripteurs' | 'salesforce') =>
        c.on('postgres_changes', { event: '*', schema: 'public', table: t }, (e) => {
          setD((o) => {
            if (!o) return o;
            const m = new Map(o[k] as Map<string, { id: string; session_id?: string; version?: number }>);
            if (e.eventType === 'DELETE') m.delete((e.old as { id: string }).id);
            else {
              const n = e.new as { id: string; session_id: string; version?: number }, a = m.get(n.id);
              if (n.session_id !== sessionId || (a?.version && n.version && a.version > n.version)) return o;
              m.set(n.id, n);
            }
            return { ...o, [k]: m };
          });
        });
      table('candidats', 'candidats'); table('contacts', 'contacts'); table('prescripteurs', 'prescripteurs'); table('salesforce_lignes', 'salesforce');
      c.on('postgres_changes', { event: '*', schema: 'public', table: 'modeles' }, bientot);
    }
    c.on('postgres_changes', { event: '*', schema: 'public', table: 'evaluations', ...(gere ? {} : { filter: f }) }, (e) => {
      if (!gere) return bientot();
      if (e.eventType !== 'DELETE') setD((o) => (o ? { ...o, evaluations: new Map(o.evaluations).set((e.new as Evaluation).candidat_id, e.new as Evaluation) } : o));
    });
    for (const t of ['creneaux', 'sessions', 'environnement']) c.on('postgres_changes', { event: '*', schema: 'public', table: t }, bientot);
    let deja = false;
    c.subscribe((s) => { if (s === 'SUBSCRIBED') { if (deja) bientot(); deja = true; } });
    const secours = setInterval(() => void recharger(), gere ? 300000 : 30000);
    const retour = () => { if (document.visibilityState === 'visible') bientot(); };
    document.addEventListener('visibilitychange', retour);
    return () => { clearTimeout(relance); clearInterval(secours); document.removeEventListener('visibilitychange', retour); void sb.removeChannel(c); };
  }, [sessionId, gere, recharger]);

  // Qui est sur quelle fiche.
  useEffect(() => {
    if (!gere) return;
    const c = sb.channel('presence-fiches', { config: { private: true, presence: { key: moi.id } } });
    canal.current = c;
    c.on('presence', { event: 'sync' }, () => {
      const m = new Map<string, string>();
      for (const [qui, l] of Object.entries(c.presenceState<{ fiche: string | null; prenom: string }>())) if (qui !== moi.id) for (const x of l) if (x.fiche) m.set(x.fiche, x.prenom);
      setPresents(m);
    });
    void sb.realtime.setAuth().then(() => c.subscribe((s) => { if (s === 'SUBSCRIBED') void c.track({ fiche: suivi.current, prenom: moi.prenom }); }));
    return () => { canal.current = null; void sb.removeChannel(c); };
  }, [gere, moi]);
  const suivre = useCallback((id: string | null) => { if (suivi.current === id) return; suivi.current = id; void canal.current?.track({ fiche: id, prenom: moi.prenom }); }, [moi]);
  useEffect(() => { if (fiche || message) suivre(message?.candidats[0] ?? fiche); else if (!location.pathname.startsWith('/appel')) suivre(null); }, [fiche, message, suivre]);

  const dire = useCallback<Outil['dire']>((texte, o) => setToast({ texte, ...o, cle: Date.now() }), []);
  const integrer = useCallback((l: FicheRendue[]) => setD((o) => {
    if (!o) return o;
    const candidats = new Map(o.candidats), contacts = new Map(o.contacts);
    for (const f of l) { if ((candidats.get(f.candidat.id)?.version ?? 0) <= f.candidat.version) candidats.set(f.candidat.id, f.candidat); for (const k of f.contacts) contacts.set(k.id, k); }
    return { ...o, candidats, contacts };
  }), []);
  const ref = useRef(d); ref.current = d;

  const agir = useCallback<Outil['agir']>(async (id, action, p = {}, silencieux) => {
    const c = ref.current?.candidats.get(id);
    if (!c) return false;
    const { data, error } = await sb.rpc('agir', { p_candidat: id, p_version: c.version, p_action: action, p, p_cle: crypto.randomUUID() });
    if (error) { dire(texteErreur(error.message), { erreur: true }); if (error.message === 'CONFLIT') void recharger(); return false; }
    const f = data as FicheRendue;
    integrer([f]);
    if (!silencieux) dire('Enregistré', { journal: f.journal });
    return true;
  }, [dire, integrer, recharger]);
  const annuler = useCallback(async (journal: number) => {
    const { data, error } = await sb.rpc('annuler', { p_journal: journal });
    if (error) return dire(texteErreur(error.message), { erreur: true });
    integrer([data as FicheRendue]); dire('Action annulée');
  }, [dire, integrer]);

  const decalage = d?.decalage ?? 0;
  const maintenant = useMemo(() => new Date(tic + decalage * 864e5), [tic, decalage]);
  const groupes = useMemo(() => { const m = new Map<string, Contact[]>(); for (const k of d?.contacts.values() ?? []) { const l = m.get(k.candidat_id); if (l) l.push(k); else m.set(k.candidat_id, [k]); } for (const l of m.values()) l.sort((a, b) => a.quand.localeCompare(b.quand)); return m; }, [d?.contacts]);
  const session = d ? (d.sessions.find((x) => x.active) ?? d.sessions[0]) : null;
  const { etats, annonces } = useMemo(() => {
    const etats = new Map<string, Etat>(), annonces = new Map<string, Annonce>();
    if (d && session && gere) for (const c of d.candidats.values()) {
      const contacts = groupes.get(c.id) ?? [];
      etats.set(c.id, calculerEtat({ candidat: c, creneau: d.creneaux.find((x) => x.id === c.creneau_id)?.debut ?? null, prescripteur: d.prescripteurs.get(c.prescripteur_id ?? '') ?? null, contacts, delais: session.delais, maintenant }));
      const a = calculerAnnonce(c, d.evaluations.get(c.id), contacts, session.delais, maintenant);
      if (a) annonces.set(c.id, a);
    }
    return { etats, annonces };
  }, [d, session, gere, groupes, maintenant]);

  if (panne && !d) return <main className="centre"><p>Impossible de charger les données.</p><button className="principal" onClick={() => void recharger()}>Réessayer</button></main>;
  if (!d || !session) return <main className="centre"><p role="status">Chargement…</p></main>;
  const occupes = new Map<string, number>();
  for (const c of d.candidats.values()) if (c.creneau_id && ['convoque', 'convocation_confirmee', 'evalue'].includes(c.etape)) occupes.set(c.creneau_id, (occupes.get(c.creneau_id) ?? 0) + 1);

  const v: Outil = { ...d, moi, session, gere, admin: moi.role === 'admin', maintenant, etats, annonces, presents, suivre, agir, annuler, integrer, dire, recharger,
    contactsDe: (id) => groupes.get(id) ?? [], restantes: (c) => Math.max(0, c.places - (occupes.get(c.id) ?? 0)),
    ecrire: setMessage, ouvrirFiche: setFiche, sortir: setSortie, appelerPrescripteur: setAppelP,
    setEvaluation: (e) => setD((o) => (o ? { ...o, evaluations: new Map(o.evaluations).set(e.candidat_id, e) } : o)) };
  return (
    <Ctx.Provider value={v}>
      {children}
      {fiche && d.candidats.has(fiche) && <Fiche key={fiche} id={fiche} fermer={() => setFiche(null)} />}
      {sortie && d.candidats.has(sortie) && <Sortie id={sortie} fermer={() => setSortie(null)} />}
      {appelP && d.candidats.has(appelP) && <AppelPrescripteur id={appelP} fermer={() => setAppelP(null)} />}
      {message && <Message key={message.candidats.join() + message.modele + message.canal} demande={message} fermer={() => { const m = message; setMessage(null); m.apres?.(); }} />}
      <div className="toasts" role="status" popover="manual" ref={(n) => { if (n && toast) { try { n.hidePopover(); } catch {} n.showPopover(); } }}>
        {toast && <div key={toast.cle} className={toast.erreur ? 'toast erreur' : 'toast'}><span>{toast.texte}</span>
          {toast.journal && <button onClick={() => { const j = toast.journal!; setToast(null); void annuler(j); }}>Annuler</button>}
          {toast.annuler && <button onClick={() => { const f = toast.annuler!; setToast(null); f(); }}>Annuler</button>}
          <button className="discret" aria-label="Fermer" onClick={() => setToast(null)}>✕</button></div>}
      </div>
    </Ctx.Provider>
  );
}

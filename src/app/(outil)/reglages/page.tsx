'use client';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Copier, Etiquette } from '@/composants/base';
import { chargerSession, texteErreur, useOutil } from '@/composants/outil';
import { calculerBilan } from '@/lib/bilan';
import { telecharger } from '@/lib/csv';
import { dateChiffres, dateCourte, heure, instantParis, jourParis } from '@/lib/dates';
import { NOMS_VARIABLES } from '@/lib/messages';
import { sb } from '@/lib/supabase';
import { afficherTelephone, normaliserTelephone } from '@/lib/telephone';
import type { Creneau, Delais, LigneJournal, Modele, Role, Session } from '@/lib/types';

const ONGLETS = [['session', 'Session'], ['creneaux', 'Créneaux'], ['messages', 'Messages'], ['relances', 'Relances'], ['envoi', 'Envoi'], ['comptes', 'Comptes'], ['donnees', 'Données'], ['journal', 'Journal']] as const;
const DELAIS: [keyof Delais, string][] = [['premier_appel', 'Appeler un nouveau candidat sous'], ['sms_puis_appel', 'Deuxième appel après un SMS sans réponse'], ['appel_puis_relance', 'Relance SMS après le deuxième appel'], ['relance_puis_prescripteur', 'Contacter le prescripteur après la relance'], ['prescripteur_relance', 'Relancer le prescripteur'], ['prescripteur_abandon', 'Proposer « Injoignable »'], ['convocation_relance', 'Relancer une convocation sans réponse'], ['rappel_evaluation', "Rappel avant l'évaluation"], ['annonce_relance', 'Relancer une annonce sans réponse']];
const ROLES: [Role, string][] = [['admin', 'Administration'], ['accompagnement', 'Contacts'], ['formateur', 'Évaluations']];

export default function Reglages() {
  const o = useOutil(), [onglet, setOnglet] = useState<string>('session');
  useEffect(() => { const f = () => { const h = location.hash.slice(1); if (ONGLETS.some(([k]) => k === h)) setOnglet(h); }; f(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  if (!o.admin) return null;
  const contenu: Record<string, ReactNode> = { session: <FormSession key={o.session.id} />, creneaux: <Creneaux />, messages: <Messages />, relances: <Relances />, envoi: <Envoi />, comptes: <Comptes />, donnees: <DonneesPersonnelles />, journal: <Journal /> };
  return <main id="contenu" className="reglages"><h1>Réglages</h1><nav className="onglets" aria-label="Réglages">{ONGLETS.map(([k, n]) => <a key={k} href={`#${k}`} aria-current={onglet === k ? 'page' : undefined}>{n}</a>)}</nav><section className="carte">{contenu[onglet]}</section></main>;
}
function useSauver() {
  const o = useOutil();
  return async (x: Partial<Session>) => { const { error } = await sb.from('sessions').update(x).eq('id', o.session.id); if (error) { o.dire(texteErreur(error.message), { erreur: true }); return; } await o.recharger(); o.dire('Réglages enregistrés'); };
}

function FormSession() {
  const o = useOutil(), sauver = useSauver(), [s, setS] = useState({ ...o.session, telephone_equipe: afficherTelephone(o.session.telephone_equipe) }), [nouvelle, setNouvelle] = useState(false);
  const c = (k: keyof Session, t: string, type = 'text') => <label>{t}<input required={k !== 'telephone_equipe'} type={type} min={type === 'number' ? 0 : undefined} value={s[k] as string} onChange={(e) => setS({ ...s, [k]: type === 'number' ? Number(e.target.value) : e.target.value })} /></label>;
  async function creer() {
    const { id: _i, bilan: _b, purgee_le: _p, active: _a, ...reste } = o.session;
    const n = Number(o.session.nom.match(/\d+/)?.[0] ?? 0) + 1;
    const a = await sb.from('sessions').update({ active: false }).eq('id', o.session.id);
    const b = a.error ?? (await sb.from('sessions').insert({ ...reste, nom: `Session ${n}`, active: true })).error;
    if (b) { await sb.from('sessions').update({ active: true }).eq('id', o.session.id); return o.dire(texteErreur(b.message), { erreur: true }); }
    setNouvelle(false); await o.recharger(); o.dire(`Session ${n} ouverte. Vérifiez les dates et ajoutez les créneaux.`);
  }
  return <form onSubmit={(e) => { e.preventDefault(); const t = normaliserTelephone(s.telephone_equipe); if (t === null) return o.dire(texteErreur('TELEPHONE_INVALIDE'), { erreur: true }); if (s.date_fin < s.date_debut) return o.dire('La date de fin est avant le début.', { erreur: true });
    void sauver({ nom: s.nom, date_debut: s.date_debut, date_fin: s.date_fin, date_rentree: s.date_rentree, heure_rentree: s.heure_rentree, places_a11: s.places_a11, places_a1: s.places_a1, adresse: s.adresse, signataire: s.signataire, telephone_equipe: t }); }}>
    <div className="grille">{c('nom', 'Nom')}{c('date_debut', 'Début des cours', 'date')}{c('date_fin', 'Fin des cours', 'date')}{c('date_rentree', 'Jour de rentrée', 'date')}{c('heure_rentree', 'Heure de rentrée')}{c('places_a11', 'Places groupe A1.1', 'number')}{c('places_a1', 'Places groupe A1', 'number')}{c('adresse', 'Adresse')}{c('signataire', 'Signataire')}{c('telephone_equipe', "Téléphone de l'équipe")}</div>
    {!o.session.telephone_equipe && <p className="alerte">Téléphone de l&apos;équipe à renseigner : le SMS après un appel sans réponse en a besoin.</p>}
    <footer><button className="principal">Enregistrer</button>{nouvelle ? <><span>Ouvrir une nouvelle session avec les mêmes réglages ?</span><button type="button" onClick={() => setNouvelle(false)}>Non</button><button type="button" onClick={creer}>Oui, ouvrir</button></> : <button type="button" onClick={() => setNouvelle(true)}>Ouvrir la session suivante</button>}</footer></form>;
}

function Creneaux() {
  const o = useOutil(), [jour, setJour] = useState(''), [h, setH] = useState('09:00'), [n, setN] = useState(8);
  const pris = (k: Creneau) => [...o.candidats.values()].filter((c) => c.creneau_id === k.id).length;
  const fin = async (r: PromiseLike<{ error: { message: string } | null }>, ok: string) => { const { error } = await r; if (error) o.dire(texteErreur(error.message), { erreur: true }); else { await o.recharger(); o.dire(ok); } };
  const aVerifier = o.creneaux.filter((k) => k.a_verifier);
  return <>{aVerifier.length > 0 && <div className="alerte"><span><strong>À vérifier :</strong> 8 personnes par créneau est une valeur provisoire.</span><button onClick={() => fin(sb.from('creneaux').update({ a_verifier: false }).in('id', aVerifier.map((k) => k.id)), 'Places confirmées')}>C&apos;est vérifié</button></div>}
    <table><thead><tr><th>Date</th><th>Heure</th><th>Places</th><th>Convoqués</th><th /></tr></thead><tbody>{o.creneaux.map((k) => <tr key={k.id}><td>{dateCourte(k.debut)}</td><td>{heure(k.debut)}</td>
      <td><input type="number" min={pris(k)} max={200} defaultValue={k.places} key={k.places} aria-label={`Places le ${dateCourte(k.debut)}`} onBlur={(e) => { const v = Number(e.target.value); if (v !== k.places && v >= pris(k)) void fin(sb.from('creneaux').update({ places: v, a_verifier: false }).eq('id', k.id), 'Places enregistrées'); else e.target.value = String(k.places); }} /> {k.a_verifier && <Etiquette ton="orange">à vérifier</Etiquette>}</td>
      <td>{pris(k)}</td><td><button disabled={pris(k) > 0} title={pris(k) ? 'Des personnes sont convoquées' : undefined} onClick={() => fin(sb.from('creneaux').delete().eq('id', k.id), 'Créneau supprimé')}>Supprimer</button></td></tr>)}</tbody></table>
    <form className="ligne-champs" onSubmit={(e) => { e.preventDefault(); void fin(sb.from('creneaux').insert({ session_id: o.session.id, debut: instantParis(jour, h), places: n }), 'Créneau ajouté'); }}><label>Date<input type="date" required value={jour} onChange={(e) => setJour(e.target.value)} /></label><label>Heure<input type="time" required value={h} onChange={(e) => setH(e.target.value)} /></label><label>Places<input type="number" min={1} max={200} value={n} onChange={(e) => setN(Number(e.target.value))} /></label><button className="principal">Ajouter</button></form></>;
}

function Messages() {
  const o = useOutil();
  return <><p>Les mots entre accolades sont remplacés automatiquement. Disponibles : {Object.entries(NOMS_VARIABLES).map(([k]) => `{${k}}`).join(' ')}</p>{o.modeles.map((m) => <UnModele key={m.cle + m.corps + m.objet} m={m} />)}</>;
}
function UnModele({ m }: { m: Modele }) {
  const o = useOutil(), [corps, setCorps] = useState(m.corps), [objet, setObjet] = useState(m.objet), inconnues = [...(corps + objet).matchAll(/\{(\w+)\}/g)].map((x) => x[1]).filter((k) => !(k in NOMS_VARIABLES)), change = corps !== m.corps || objet !== m.objet;
  return <details className="modele"><summary>{m.nom}</summary>{m.cle !== 'script_appel' && <label>Objet du mail<input value={objet} onChange={(e) => setObjet(e.target.value)} /></label>}<label>Texte<textarea rows={6} value={corps} onChange={(e) => setCorps(e.target.value)} /></label>{inconnues.length > 0 && <p className="alerte">Champ inconnu : {inconnues.join(', ')}</p>}
    <button className="principal" disabled={!change || inconnues.length > 0 || !corps.trim()} onClick={async () => { const { error } = await sb.from('modeles').update({ corps, objet }).eq('cle', m.cle); if (error) return o.dire(texteErreur(error.message), { erreur: true }); await o.recharger(); o.dire('Modèle enregistré'); }}>Enregistrer</button></details>;
}

function Relances() {
  const o = useOutil(), sauver = useSauver(), [d, setD] = useState(o.session.delais);
  return <form onSubmit={(e) => { e.preventDefault(); void sauver({ delais: d }); }}><p>Délais en jours ouvrés. Le SMS après un appel sans réponse est proposé le jour même.</p><div className="grille">{DELAIS.map(([k, t]) => <label key={k}>{t}<input type="number" required min={1} max={30} value={d[k]} onChange={(e) => setD({ ...d, [k]: Number(e.target.value) })} /></label>)}<label>Rappel de suppression des données (jours après la fin)<input type="number" required min={0} max={365} value={d.purge_apres} onChange={(e) => setD({ ...d, purge_apres: Number(e.target.value) })} /></label></div><footer><button className="principal">Enregistrer</button></footer></form>;
}

function Envoi() {
  const o = useOutil(), sauver = useSauver(), s = o.session;
  return <><fieldset><legend>Mode d&apos;envoi</legend>
    <label className="case"><input type="radio" name="mode" checked={s.mode_envoi === 'manuel'} onChange={() => sauver({ mode_envoi: 'manuel' })} /> <span><strong>Manuel</strong> : l&apos;outil ouvre le SMS ou le mail déjà rempli. Sans abonnement.</span></label>
    <label className="case"><input type="radio" name="mode" checked={s.mode_envoi === 'connecte'} onChange={() => sauver({ mode_envoi: 'connecte' })} /> <span><strong>Connecté</strong> : le message part depuis l&apos;outil. {o.test ? 'Dans cette version de test, l’envoi est simulé.' : 'Demande un prestataire, à brancher avant.'}</span></label></fieldset>
    <label className="case"><input type="checkbox" checked={s.sms_economique} onChange={(e) => sauver({ sms_economique: e.target.checked })} /> <span>SMS économiques : remplace « ç », « ê », « ô » par « c », « e », « o » pour payer moins de SMS</span></label>
    <label className="case"><input type="checkbox" checked={s.whatsapp} onChange={(e) => sauver({ whatsapp: e.target.checked })} /> <span>Bouton WhatsApp : le numéro du candidat est alors transmis à Meta</span></label></>;
}

function Comptes() {
  const o = useOutil(), [mails, setMails] = useState(new Map<string, { email: string; vu: string | null }>()), [lien, setLien] = useState<{ nom: string; url: string } | null>(null), [f, setF] = useState({ prenom: '', email: '', role: 'accompagnement' as Role });
  const demander = useCallback(async (corps: object) => { const r = await fetch('/api/comptes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) }).catch(() => null), x = await r?.json().catch(() => null); if (!x || x.erreur) { o.dire(texteErreur(x?.erreur), { erreur: true }); return null; } return x; }, [o]);
  const lister = async () => { const x = await demander({ action: 'liste' }); if (x) setMails(new Map(x.comptes.map((c: { id: string; email: string; vu: string | null }) => [c.id, c]))); };
  useEffect(() => { void lister(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <><table><thead><tr><th>Prénom</th><th>Mail</th><th>Accès</th><th>Dernière connexion</th><th /></tr></thead><tbody>{o.profils.map((p) => <tr key={p.id}><td>{p.prenom}{!p.actif && <> <Etiquette ton="gris">désactivé</Etiquette></>}</td><td>{mails.get(p.id)?.email}</td>
      <td><select aria-label={`Accès de ${p.prenom}`} disabled={p.id === o.moi.id} value={p.role} onChange={async (e) => { if (await demander({ action: 'modifier', id: p.id, role: e.target.value, actif: p.actif })) await o.recharger(); }}>{ROLES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></td><td>{mails.get(p.id)?.vu ? dateChiffres(mails.get(p.id)!.vu!) : 'Jamais'}</td>
      <td><div className="rangee"><button onClick={async () => { const x = await demander({ action: 'lien', id: p.id }); if (x) setLien({ nom: p.prenom, url: location.origin + x.lien }); }}>Lien de mot de passe</button>{p.id !== o.moi.id && <><button onClick={async () => { if (await demander({ action: 'double_auth', id: p.id })) o.dire(`${p.prenom} devra reconfigurer son téléphone`); }}>Téléphone perdu</button><button onClick={async () => { if (await demander({ action: 'modifier', id: p.id, role: p.role, actif: !p.actif })) await o.recharger(); }}>{p.actif ? 'Désactiver' : 'Réactiver'}</button></>}</div></td></tr>)}</tbody></table>
    {lien && <div className="alerte"><span>Lien personnel de <strong>{lien.nom}</strong>, à transmettre de façon privée. Il sert une seule fois et expire vite.</span><Copier className="principal" texte={lien.url}>Copier le lien</Copier></div>}
    <h2>Inviter quelqu&apos;un</h2><form className="ligne-champs" onSubmit={async (e) => { e.preventDefault(); const x = await demander({ action: 'inviter', ...f }); if (x) { setLien({ nom: f.prenom, url: location.origin + x.lien }); setF({ ...f, prenom: '', email: '' }); await o.recharger(); await lister(); } }}><label>Prénom<input required maxLength={60} value={f.prenom} onChange={(e) => setF({ ...f, prenom: e.target.value })} /></label><label>Mail<input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label><label>Accès<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{ROLES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label><button className="principal">Créer le lien d&apos;invitation</button></form></>;
}

function DonneesPersonnelles() {
  const o = useOutil(), [cible, setCible] = useState(''), [mot, setMot] = useState(''), s = o.sessions.find((x) => x.id === cible);
  async function exporter() { const d = await chargerSession(o.session.id); telecharger(`triptik-export-${jourParis(new Date())}.json`, JSON.stringify({ session: o.session, creneaux: o.creneaux, modeles: o.modeles, ...d }, null, 1), 'application/json'); }
  async function purger() { const d = await chargerSession(s!.id); const { error } = await sb.rpc('purger_session', { p_session: s!.id, p_bilan: calculerBilan(d.candidats, d.contacts, d.evaluations, d.prescripteurs) }); if (error) return o.dire(texteErreur(error.message), { erreur: true }); setCible(''); setMot(''); await o.recharger(); o.dire('Données personnelles supprimées. Le bilan est conservé.'); }
  return <><h2>Copie des données</h2><p>Ce fichier contient des données personnelles. Rangez-le dans un endroit sûr et supprimez-le ensuite.</p><button onClick={exporter}>Exporter toute la session</button>
    <h2>Fin de session</h2><p>Supprime les candidats, prescripteurs, messages et l&apos;historique. Seuls les chiffres du bilan restent. C&apos;est définitif.</p>
    <label>Session<select value={cible} onChange={(e) => { setCible(e.target.value); setMot(''); }}><option value="">Choisir</option>{o.sessions.filter((x) => !x.purgee_le).map((x) => <option key={x.id} value={x.id}>{x.nom} (fin le {dateChiffres(x.date_fin)})</option>)}</select></label>
    {s && <><label>Écrivez « {s.nom} » pour confirmer<input value={mot} onChange={(e) => setMot(e.target.value)} /></label><button className="danger" disabled={mot.trim() !== s.nom} onClick={purger}>Supprimer les données personnelles</button></>}</>;
}

function Journal() {
  const o = useOutil(), [l, setL] = useState<LigneJournal[]>([]), [page, setPage] = useState(0);
  useEffect(() => { void sb.from('journal').select('id, candidat_id, par, quand, action, detail, annulable, annule_le').order('id', { ascending: false }).range(page * 100, page * 100 + 99).then(({ data }) => setL((data ?? []) as LigneJournal[])); }, [page]);
  const nom = (id: string | null) => { const c = o.candidats.get(id ?? ''); return c ? `${c.prenom} ${c.nom}` : ''; };
  return <><table><thead><tr><th>Quand</th><th>Qui</th><th>Action</th><th>Candidat</th></tr></thead><tbody>{l.map((x) => <tr key={x.id}><td>{dateCourte(x.quand)}, {heure(x.quand)}</td><td>{o.profils.find((p) => p.id === x.par)?.prenom ?? 'Prestataire'}</td><td>{x.action}{x.detail && ` : ${x.detail}`}{x.annule_le && ' (annulé)'}</td><td>{nom(x.candidat_id)}</td></tr>)}</tbody></table>
    <footer><button disabled={!page} onClick={() => setPage(page - 1)}>Plus récent</button><button disabled={l.length < 100} onClick={() => setPage(page + 1)}>Plus ancien</button></footer></>;
}

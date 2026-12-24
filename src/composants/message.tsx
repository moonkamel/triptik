'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { blocageSms } from '@/lib/dates';
import { compterSms, economiser, lienMail, lienSms, lienWhatsapp, majuscule, nomPrescripteur, remplir, variables } from '@/lib/messages';
import { sb } from '@/lib/supabase';
import { afficherTelephone, estMobile } from '@/lib/telephone';
import { Boite, Copier, Icone } from './base';
import { texteErreur, useOutil } from './outil';

export interface DemandeMessage { candidats: string[]; cible: 'candidat' | 'prescripteur'; canal?: 'sms' | 'mail' | 'whatsapp'; modele: string; prescripteur?: string | null; apres?: () => void }
type Mode = 'sms' | 'mail' | 'whatsapp';

/** Prépare un message : texte rempli, ce qui manque, ce qui bloque. Sert à l'envoi seul et à l'envoi groupé. */
export function usePreparer() {
  const o = useOutil();
  return (d: { candidats: string[]; cible: 'candidat' | 'prescripteur'; canal: Mode; modele: string; prescripteur?: string | null; texte?: string; objet?: string }) => {
    const cs = d.candidats.map((i) => o.candidats.get(i)!).filter(Boolean), c = cs[0];
    const p = o.prescripteurs.get(d.prescripteur ?? c.prescripteur_id ?? '') ?? null;
    const m = o.modeles.find((x) => x.cle === d.modele);
    const v = variables(o.session, cs.length === 1 ? c : null, o.creneaux.find((x) => x.id === c.creneau_id), p, o.evaluations.get(c.id), cs);
    const r = d.texte === undefined ? remplir(m?.corps ?? '', v) : { texte: d.texte, manque: [...d.texte.matchAll(/\{(\w+)\}/g)].map((x) => x[0]) };
    const objet = d.objet ?? remplir(m?.objet ?? '', v).texte;
    const tel = d.cible === 'candidat' ? c.telephone : p?.telephone ?? '', email = d.cible === 'candidat' ? c.email : p?.email ?? '';
    const adresse = d.canal === 'mail' ? email : tel;
    const blocages: string[] = [];
    if (cs.some((x) => x.ne_plus_contacter)) blocages.push('Cette personne ne veut plus être contactée.');
    if (r.manque.length) blocages.push(`Il manque : ${r.manque.join(', ')}.`);
    if (!r.texte.trim()) blocages.push('Le message est vide.');
    if (!adresse) blocages.push(d.canal === 'mail' ? 'Aucune adresse mail connue.' : 'Aucun numéro connu.');
    else if (d.canal !== 'mail' && !estMobile(tel)) blocages.push('Numéro fixe : pas de SMS possible.');
    if (d.canal === 'sms') { const b = blocageSms(o.maintenant); if (b) blocages.push(b + '.'); }
    return { texte: r.texte, objet, adresse, blocages, prescripteur: p, candidats: cs, nom: d.cible === 'candidat' ? `${majuscule(c.prenom)} ${majuscule(c.nom)}` : nomPrescripteur(p) || 'le prescripteur' };
  };
}

export function useEnvoyer() {
  const o = useOutil();
  /** Enregistre (mode manuel) ou envoie (mode connecté). Renvoie un code d'erreur, ou null. */
  return async (d: { candidats: string[]; cible: 'candidat' | 'prescripteur'; prescripteur: string | null; canal: Mode; modele: string; texte: string; objet: string; cle: string }, silencieux = false): Promise<string | null> => {
    const candidats = d.candidats.map((id) => ({ id, version: o.candidats.get(id)!.version }));
    if (o.session.mode_envoi === 'connecte' && d.canal !== 'whatsapp') {
      let r: Response;
      try { r = await fetch('/api/envoi', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...d, candidats }) }); } catch { return 'RESEAU'; }
      const x = await r.json().catch(() => ({ erreur: 'ERREUR' }));
      if (x.erreur) { if (x.erreur === 'CONFLIT') void o.recharger(); return x.erreur; }
      await o.recharger();
      if (!silencieux) o.dire(x.statut === 'echec' ? "Le message n'est pas arrivé" : o.test ? 'Envoi simulé (aucun vrai message)' : 'Message envoyé', { erreur: x.statut === 'echec' });
      return null;
    }
    const { data, error } = await sb.rpc('enregistrer_message', { p_candidats: candidats, p_cible: d.cible, p_prescripteur: d.cible === 'prescripteur' ? d.prescripteur : null, p_canal: d.canal, p_modele: d.modele, p_texte: d.texte, p_cle: d.cle, p_connecte: false });
    if (error) { if (error.message === 'CONFLIT') void o.recharger(); return error.message; }
    o.integrer(data.fiches);
    if (!silencieux) o.dire('Message enregistré', { journal: data.fiches.length === 1 ? data.fiches[0].journal : null });
    return null;
  };
}

export function Message({ demande, fermer }: { demande: DemandeMessage; fermer: () => void }) {
  const o = useOutil(), preparer = usePreparer(), envoyer = useEnvoyer();
  const c = o.candidats.get(demande.candidats[0])!;
  const [presc, setPresc] = useState(demande.prescripteur ?? c.prescripteur_id);
  const p = o.prescripteurs.get(presc ?? '');
  const tel = demande.cible === 'candidat' ? c.telephone : p?.telephone ?? '', mail = demande.cible === 'candidat' ? c.email : p?.email ?? '';
  const [canal, setCanal] = useState<Mode>(demande.canal ?? (estMobile(tel) ? 'sms' : mail ? 'mail' : 'sms'));
  const [modele, setModele] = useState(demande.modele);
  const [texte, setTexte] = useState<string>(), [objet, setObjet] = useState<string>();
  const [occupe, setOccupe] = useState(false), [erreur, setErreur] = useState(''), [qr, setQr] = useState(''), [ouvert, setOuvert] = useState(false);
  const cle = useRef(crypto.randomUUID());
  const eco = o.session.sms_economique && canal !== 'mail';
  const base = preparer({ candidats: demande.candidats, cible: demande.cible, canal, modele, prescripteur: presc });
  const x = preparer({ candidats: demande.candidats, cible: demande.cible, canal, modele, prescripteur: presc, texte: texte ?? (base.blocages.some((b) => b.startsWith('Il manque')) ? undefined : base.texte), objet });
  const final = eco ? economiser(x.texte) : x.texte, bloque = x.blocages.length > 0, connecte = o.session.mode_envoi === 'connecte' && canal !== 'whatsapp';
  const lien = canal === 'mail' ? lienMail(x.adresse, x.objet, final) : canal === 'sms' ? lienSms(x.adresse, final) : lienWhatsapp(x.adresse, final);
  const n = useMemo(() => compterSms(final), [final]), nEco = compterSms(economiser(final));
  useEffect(() => {
    if (bloque || connecte || canal !== 'sms') { setQr(''); return; }
    let ok = true;
    // Fabriqué dans le navigateur : rien n'est transmis à un autre service.
    QRCode.toDataURL(lien, { margin: 1, width: 296, errorCorrectionLevel: 'L' }).then((q) => ok && setQr(q)).catch(() => ok && setQr(''));
    return () => { ok = false; };
  }, [lien, bloque, connecte, canal]);
  const choix = o.modeles.filter((m) => m.cle !== 'script_appel' && m.cle.startsWith('prescripteur') === (demande.cible === 'prescripteur') && (m.cle === 'prescripteur_groupe') === demande.candidats.length > 1);
  const changer = (f: () => void) => { f(); setTexte(undefined); setObjet(undefined); setErreur(''); setOuvert(false); };

  async function valider() {
    if (occupe) return;
    setOccupe(true); setErreur('');
    const e = await envoyer({ candidats: demande.candidats, cible: demande.cible, prescripteur: presc, canal, modele, texte: final, objet: x.objet, cle: cle.current });
    setOccupe(false);
    if (e) setErreur(texteErreur(e)); else fermer();
  }
  return (
    <Boite titre={`${canal === 'mail' ? 'Mail' : canal === 'sms' ? 'SMS' : 'WhatsApp'} à ${x.nom}`} fermer={fermer} large>
      <div className="message">
        <div className="message-gauche">
          <div className="ligne-champs">
            <div className="segments" role="group" aria-label="Canal">
              {(['sms', 'mail', ...(o.session.whatsapp && demande.cible === 'candidat' ? ['whatsapp'] : [])] as Mode[]).map((k) => (
                <button key={k} aria-pressed={canal === k} disabled={k === 'mail' ? !mail : !estMobile(tel)} onClick={() => changer(() => setCanal(k))}><Icone nom={k} /> {k === 'sms' ? 'SMS' : k === 'mail' ? 'Mail' : 'WhatsApp'}</button>))}
            </div>
            <label className="grandit">Modèle<select value={modele} onChange={(e) => changer(() => setModele(e.target.value))}>{choix.map((m) => <option key={m.cle} value={m.cle}>{m.nom}</option>)}</select></label>
          </div>
          {demande.cible === 'prescripteur' && c.referent_id && c.referent_id !== c.prescripteur_id && demande.candidats.length === 1 && (
            <label>Destinataire<select value={presc ?? ''} onChange={(e) => changer(() => setPresc(e.target.value))}>{[c.prescripteur_id, c.referent_id].filter(Boolean).map((i, k) => <option key={i} value={i!}>{nomPrescripteur(o.prescripteurs.get(i!))} ({k ? 'référent' : 'correspondant'})</option>)}</select></label>)}
          <p className="destinataire">À : <strong>{x.nom}</strong> · {canal === 'mail' ? x.adresse || 'aucune adresse' : afficherTelephone(x.adresse) || 'aucun numéro'}</p>
          {canal === 'mail' && <label>Objet<input value={x.objet} onChange={(e) => setObjet(e.target.value)} /></label>}
          <label>Message<textarea rows={canal === 'mail' ? 9 : 8} value={texte ?? base.texte} onChange={(e) => setTexte(e.target.value)} /></label>
          {canal === 'sms' && <p className="aide" data-test="compte-sms">{final.length} caractères, <strong>{n.sms} SMS facturé{n.sms > 1 ? 's' : ''}</strong>{n.special && nEco.sms < n.sms && !eco ? ` (${nEco.sms} sans lettres spéciales comme « ç »)` : ''}{eco ? ' (version économique)' : ''}</p>}
          {bloque && <div className="alerte" role="alert"><Icone nom="alerte" /> <span>{x.blocages.join(' ')}</span></div>}
          {erreur && <div className="alerte" role="alert"><Icone nom="alerte" /> <span>{erreur}</span></div>}
        </div>
        {qr && <figure className="qr"><img src={qr} alt="QR code qui ouvre ce SMS sur un téléphone" width={148} height={148} /><figcaption>Scannez pour l&apos;ouvrir sur votre téléphone</figcaption></figure>}
      </div>
      {connecte ? (
        <footer><button onClick={fermer}>Fermer</button><button className="principal" disabled={bloque || occupe} onClick={valider}>{occupe ? 'Envoi…' : canal === 'mail' ? 'Envoyer le mail' : 'Envoyer le SMS'}</button></footer>
      ) : (
        <footer>
          {bloque ? <button disabled className="principal">Ouvrir</button> : <a className={ouvert ? 'bouton' : 'bouton principal'} href={lien} target={canal === 'whatsapp' ? '_blank' : undefined} rel="noreferrer" onClick={() => setOuvert(true)}>{canal === 'mail' ? 'Ouvrir le mail' : canal === 'sms' ? 'Ouvrir le SMS' : 'Ouvrir WhatsApp'}</a>}
          {!bloque && <Copier texte={final} />}
          <span className="question">Message envoyé ?</span>
          <button onClick={fermer}>Non</button>
          <button className={ouvert ? 'principal' : ''} disabled={bloque || occupe} onClick={valider}>Oui, envoyé</button>
        </footer>)}
    </Boite>
  );
}

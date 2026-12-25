'use client';
// Message à une personne suivie : à relire, puis envoyé depuis le téléphone ou la messagerie. L'outil n'envoie rien.
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { blocageSms, dateLongue, heure, instantParis, jourParis, plusJours } from '@/lib/dates';
import { compterSms, lienMail, lienSms } from '@/lib/messages';
import { messageReport } from '@/lib/social/semaine';
import type { Dossier, Evenement } from '@/lib/social/types';
import { afficherTelephone, estMobile } from '@/lib/telephone';
import { Boite, Copier, Icone } from '../base';
import { useOutil } from '../outil';
import { interdit, nomDe, TexteLibre } from './elements';
import { useSuivi } from './etat';

export const useSignature = () => { const o = useOutil(); return [o.moi.prenom, o.session.telephone_equipe ? afficherTelephone(o.session.telephone_equipe) : ''] as const; };
export function Prevenir({ d, titre, depart, trace, fermer, annuler, envoye, objet = 'Votre rendez-vous' }: { objet?: string; d: Dossier; titre: string; depart: string; trace: string; fermer: () => void; annuler?: { nom: string; faire: () => void }; envoye?: () => void }) {
  const o = useOutil(), s = useSuivi(), mobile = estMobile(d.telephone), [canal, setCanal] = useState<'sms' | 'mail'>(mobile || !d.email ? 'sms' : 'mail'), [texte, setTexte] = useState(depart), [qr, setQr] = useState(''), [ouvert, setOuvert] = useState(false), [occupe, setOccupe] = useState(false), cle = useRef(crypto.randomUUID());
  const heures = canal === 'sms' ? blocageSms(o.maintenant) : null, impossible = canal === 'sms' ? !mobile : !d.email, bloque = !!heures || impossible || !texte.trim() || interdit(texte);
  const lien = canal === 'sms' ? lienSms(d.telephone, texte) : lienMail(d.email, objet, texte);
  // Le QR code est fabriqué dans le navigateur : rien n'est transmis à un autre service.
  useEffect(() => { let ok = true; if (bloque || canal !== 'sms') { setQr(''); return; } QRCode.toDataURL(lien, { margin: 1, width: 296, errorCorrectionLevel: 'L' }).then((q) => ok && setQr(q)).catch(() => ok && setQr('')); return () => { ok = false; }; }, [lien, bloque, canal]);
  const noter = async () => { if (occupe) return; setOccupe(true); const ok = await s.creer('suivi_evenements', [{ id: cle.current, dossier_id: d.id, type: 'message', quand: o.maintenant.toISOString(), texte: trace, fait: true }], 'Message noté dans le dossier', true); setOccupe(false); if (ok) { fermer(); envoye?.(); } };
  return <Boite titre={titre} fermer={fermer} large><div className="message"><div className="message-gauche">
    <div className="rangee"><div className="segments" role="group" aria-label="Canal"><button aria-pressed={canal === 'sms'} disabled={!mobile} onClick={() => { setCanal('sms'); setOuvert(false); }}><Icone nom="sms" /> SMS</button><button aria-pressed={canal === 'mail'} disabled={!d.email} onClick={() => { setCanal('mail'); setOuvert(false); }}><Icone nom="mail" /> Mail</button></div><span>À : <strong>{nomDe(d)}</strong>{!impossible && ` · ${canal === 'sms' ? afficherTelephone(d.telephone) : d.email}`}</span></div>
    <TexteLibre nom="Message à relire" valeur={texte} changer={(t) => { setTexte(t); setOuvert(false); }} lignes={6} max={800} />
    {canal === 'sms' && <p className="aide">{compterSms(texte).sms} SMS</p>}
    {impossible ? <p className="alerte"><Icone nom="alerte" /> Il manque un numéro de portable ou une adresse mail dans le dossier.</p> : heures && <p className="alerte"><Icone nom="alerte" /> {heures}. Vous pouvez copier le texte pour plus tard.</p>}</div>
    {qr && <figure className="qr"><img src={qr} alt="QR code qui ouvre ce SMS sur un téléphone" width={148} height={148} /><figcaption>Scannez pour l&apos;ouvrir sur votre téléphone</figcaption></figure>}</div>
    <footer>{annuler && <button className="discret" onClick={annuler.faire}>{annuler.nom}</button>}{!bloque && <a className={ouvert ? 'bouton' : 'bouton principal'} href={lien} onClick={() => setOuvert(true)}>{canal === 'sms' ? 'Ouvrir le SMS' : 'Ouvrir le mail'}</a>}<Copier texte={texte} /><span className="question">Message envoyé ?</span><button onClick={fermer}>Non</button><button className={ouvert ? 'principal' : ''} disabled={impossible || occupe || interdit(texte)} onClick={() => void noter()}>Oui, envoyé</button></footer></Boite>;
}
/** Un rendez-vous vient de changer de date : proposer de prévenir, ou de revenir en arrière. */
export function PrevenirReport({ e, d, quand, fermer }: { e: Evenement; d: Dossier; quand: string; fermer: () => void }) {
  const s = useSuivi(), [moi, tel] = useSignature();
  return <Prevenir d={d} titre={`Prévenir ${nomDe(d)}`} depart={messageReport(d, quand, moi, tel)} trace={`Nouvelle date de rendez-vous : ${dateLongue(quand)} à ${heure(quand)}`} fermer={fermer} annuler={{ nom: 'Remettre à sa place', faire: () => { fermer(); void s.modifier('suivi_evenements', { id: e.id, version: e.version + 1 }, { quand: e.quand, fait: e.fait }, 'Rendez-vous remis à sa place'); } }} />;
}
/** Choisir une autre date, au clavier ou pour une date lointaine. */
export function Reporter({ e, d, fermer }: { e: Evenement; d: Dossier; fermer: () => void }) {
  const o = useOutil(), s = useSuivi(), auj = jourParis(o.maintenant), j = jourParis(e.quand), [jour, setJour] = useState(j > auj ? j : plusJours(auj, 1)), h0 = new Date(e.quand).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }), [hm, setHm] = useState(h0), [fait, setFait] = useState<string | null>(null), [occupe, setOccupe] = useState(false);
  const quand = jour && hm ? instantParis(jour, hm) : '', ok = !!quand && quand > o.maintenant.toISOString() && jour <= plusJours(auj, 730) && quand !== new Date(e.quand).toISOString();
  if (fait) return <PrevenirReport e={e} d={d} quand={fait} fermer={fermer} />;
  return <Boite titre={`Changer la date : ${nomDe(d)}`} fermer={fermer}><form onSubmit={async (x) => { x.preventDefault(); setOccupe(true); if (await s.modifier('suivi_evenements', e, { quand, fait: false }, '')) setFait(quand); setOccupe(false); }}>
    <p>Prévu le {dateLongue(e.quand)} à {heure(e.quand)}.</p><div className="ligne-champs"><label>Nouvelle date<input type="date" min={auj} value={jour} onChange={(x) => setJour(x.target.value)} /></label><label>Heure<input type="time" value={hm} onChange={(x) => setHm(x.target.value)} /></label></div>
    <footer><button type="button" onClick={fermer}>Annuler</button><button className="principal" disabled={!ok || occupe}>Changer la date</button></footer></form></Boite>;
}

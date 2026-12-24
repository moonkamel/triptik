'use client';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { sb } from '@/lib/supabase';

/** Deuxième étape : configure l'application de codes la première fois, puis demande un code. */
export function DoubleAuth({ fini }: { fini: () => void | Promise<void> }) {
  const [facteur, setFacteur] = useState<string | null>(null), [qr, setQr] = useState(''), [secret, setSecret] = useState(''), [code, setCode] = useState(''), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false), lance = useRef(false);
  useEffect(() => { if (lance.current) return; lance.current = true; void (async () => {
    const { data } = await sb.auth.mfa.listFactors();
    if (data?.totp.length) return setFacteur(data.totp[0].id);
    for (const f of data?.all ?? []) if (f.status === 'unverified') await sb.auth.mfa.unenroll({ factorId: f.id });
    const r = await sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'Triptik Recrutement' });
    if (r.error) return setErreur('Impossible de préparer la double authentification. Rechargez la page.');
    setQr(await QRCode.toDataURL(r.data.totp.uri, { margin: 1, width: 400 })); setSecret(r.data.totp.secret); setFacteur(r.data.id);
  })(); }, []);
  return <form onSubmit={async (e) => { e.preventDefault(); if (!facteur || occupe) return; setOccupe(true); setErreur(''); const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: facteur, code: code.replace(/\s/g, '') }); if (error) { setErreur("Ce code n'est pas bon. Attendez le suivant et réessayez."); setCode(''); setOccupe(false); } else await fini(); }}>
    {qr ? <><p>Installez une application de codes sur votre téléphone (Google Authenticator, Microsoft Authenticator…), puis scannez ce carré.</p><img src={qr} alt="QR code pour l'application de codes" width={200} height={200} /><details><summary>Je ne peux pas scanner</summary><p>Saisissez cette clé dans l&apos;application : <code data-test="cle">{secret}</code></p></details></> : <p>Ouvrez votre application de codes sur votre téléphone.</p>}
    <label>Code à 6 chiffres<input inputMode="numeric" autoComplete="one-time-code" autoFocus required pattern="[0-9 ]{6,7}" value={code} onChange={(e) => setCode(e.target.value)} /></label>{erreur && <p className="alerte" role="alert">{erreur}</p>}<button className="principal" disabled={!facteur || occupe}>Valider</button></form>;
}
/** Rechargement complet, pour que les cookies de session soient relus par le serveur. */
export function entrer() { localStorage.setItem('triptik-activite', String(Date.now())); location.assign('/'); }

'use client';
import { useEffect, useRef, useState } from 'react';
import { DoubleAuth, entrer } from '@/composants/double-auth';
import { sansCode, sb } from '@/lib/supabase';

export default function Invitation() {
  const [etape, setEtape] = useState<'attente' | 'code' | 'mdp' | 'erreur'>('attente'), [mdp, setMdp] = useState(''), [erreur, setErreur] = useState(''), lien = useRef<URLSearchParams | null>(null);
  useEffect(() => { lien.current = new URLSearchParams(location.hash.slice(1)); history.replaceState(null, '', '/invitation'); if (!lien.current.get('jeton')) setEtape('erreur'); }, []);
  // Le lien n'est utilisé qu'au clic : un aperçu automatique de messagerie ne le consomme pas.
  async function ouvrir() { await sb.auth.signOut({ scope: 'local' }); const { error } = await sb.auth.verifyOtp({ token_hash: lien.current!.get('jeton')!, type: lien.current!.get('type') === 'recovery' ? 'recovery' : 'invite' }); setEtape(error ? 'erreur' : (await sansCode()) ? 'mdp' : 'code'); }
  return <main className="connexion"><div className="carte"><h1 className="marque">Triptik<i aria-hidden="true" /></h1>
    {etape === 'erreur' ? <p>Ce lien a déjà servi ou a expiré. Demandez-en un nouveau à Tarik.</p> : etape === 'attente' ? <><p>Bienvenue. Gardez votre téléphone près de vous.</p><button className="principal" onClick={ouvrir}>Commencer</button></>
      : etape === 'code' ? <DoubleAuth fini={() => setEtape('mdp')} /> : <form method="post" onSubmit={async (e) => { e.preventDefault(); setErreur(''); const { error } = await sb.auth.updateUser({ password: mdp }); if (error && error.code !== 'same_password') setErreur('Ce mot de passe est refusé. Choisissez-en un plus long.'); else entrer(); }}><label>Choisissez un mot de passe<input type="password" autoComplete="new-password" minLength={12} required value={mdp} onChange={(e) => setMdp(e.target.value)} /></label><p className="aide">12 caractères au minimum. Une phrase, c&apos;est très bien.</p>{erreur && <p className="alerte" role="alert">{erreur}</p>}<button className="principal">Enregistrer</button></form>}</div></main>;
}

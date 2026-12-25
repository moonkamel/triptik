'use client';
import { useEffect, useState } from 'react';
import { DoubleAuth, entrer } from '@/composants/double-auth';
import { sansCode, sb } from '@/lib/supabase';

export default function Connexion() {
  const [etape, setEtape] = useState<'mdp' | 'code'>('mdp'), [email, setEmail] = useState(''), [mdp, setMdp] = useState(''), [erreur, setErreur] = useState(''), [pret, setPret] = useState(false);
  useEffect(() => { setPret(true); }, []);
  return <main className="connexion"><div className="carte"><h1 className="marque">Triptik<i aria-hidden="true" /></h1>
    {etape === 'mdp' ? <form method="post" onSubmit={async (e) => { e.preventDefault(); setErreur(''); setPret(false); const { error } = await sb.auth.signInWithPassword({ email, password: mdp }); if (!error && await sansCode()) return entrer(); setPret(true); if (error) setErreur(error.status === 429 ? "Trop d'essais. Attendez quelques minutes." : 'Mail ou mot de passe incorrect.'); else setEtape('code'); }}>
      <label>Mail<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Mot de passe<input type="password" autoComplete="current-password" required value={mdp} onChange={(e) => setMdp(e.target.value)} /></label>{erreur && <p className="alerte" role="alert">{erreur}</p>}<button className="principal" disabled={!pret}>Continuer</button><p className="aide">Mot de passe oublié ? Demandez un lien à Tarik.</p></form> : <DoubleAuth fini={entrer} />}</div></main>;
}

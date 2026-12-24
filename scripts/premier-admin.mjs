// Crée le tout premier compte administrateur d'une base neuve et affiche son lien d'invitation.
// Usage : node --env-file=.env.reel scripts/premier-admin.mjs <prénom> <mail> <adresse du site>
import { createClient } from '@supabase/supabase-js';
const [prenom, email, site] = process.argv.slice(2), { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: cle } = process.env;
if (!prenom || !email || !site || !url || !cle) { console.error('Usage : node --env-file=.env.reel scripts/premier-admin.mjs <prénom> <mail> <adresse du site>'); process.exit(1); }
const m = createClient(url, cle, { auth: { persistSession: false, autoRefreshToken: false } });
const { count, error } = await m.from('profils').select('id', { count: 'exact', head: true }).eq('role', 'admin');
if (error) { console.error('Base injoignable, ou tables pas encore créées.'); process.exit(1); }
if (count) { console.error('Un administrateur existe déjà. Utilisez Réglages > Comptes.'); process.exit(1); }
const l = await m.auth.admin.generateLink({ type: 'invite', email });
if (l.error) { console.error('Compte impossible à créer :', l.error.code); process.exit(1); }
const p = await m.from('profils').insert({ id: l.data.user.id, prenom, role: 'admin' });
if (p.error) { await m.auth.admin.deleteUser(l.data.user.id); console.error('Profil impossible à créer :', p.error.code); process.exit(1); }
console.log(`Ouvrez ce lien maintenant, il ne sert qu'une fois :\n${site.replace(/\/$/, '')}/invitation#jeton=${l.data.properties.hashed_token}&type=invite`);

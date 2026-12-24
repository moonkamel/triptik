import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Evenement, Fournisseur } from './index';

/** N'envoie rien. Un numéro finissant par 99 simule un échec. */
export const simulateur: Fournisseur = {
  nom: 'Simulateur', factice: true,
  async envoyer(e) { return { id: 'sim-' + e.cle, statut: e.destinataire.endsWith('99') ? 'echec' : 'recu' }; },
  async lire(corps, entetes) {
    const secret = process.env.MESSAGERIE_SECRET, recu = Buffer.from(entetes.get('x-signature') ?? '', 'hex');
    if (!secret) return null;
    const attendu = createHmac('sha256', secret).update(corps).digest();
    if (recu.length !== attendu.length || !timingSafeEqual(recu, attendu)) return null;
    try { return JSON.parse(corps) as Evenement; } catch { return null; }
  },
};

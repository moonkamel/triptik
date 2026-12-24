import 'server-only';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const cle = () => { const k = Buffer.from(process.env.AGENDA_CLE ?? '', 'base64'); if (k.length !== 32) throw new Error('CLE'); return k; };
/** Le propriétaire est lié au contenu : un accès copié sur une autre ligne ne s'ouvre pas. */
export function fermer(texte: string, proprietaire: string): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', cle(), iv).setAAD(Buffer.from(proprietaire)), t = Buffer.concat([c.update(texte, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), t]).toString('base64');
}
export function ouvrir(ferme: string, proprietaire: string): string {
  const b = Buffer.from(ferme, 'base64'), d = createDecipheriv('aes-256-gcm', cle(), b.subarray(0, 12)).setAAD(Buffer.from(proprietaire)).setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
export const cleValable = () => Buffer.from(process.env.AGENDA_CLE ?? '', 'base64').length === 32;

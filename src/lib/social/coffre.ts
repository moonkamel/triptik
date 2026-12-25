import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const cle = () => Buffer.from(process.env.DOCUMENTS_CLE ?? '', 'base64');
/** Sans clé, le lien de dépôt est éteint. */
export const depotActif = () => cle().length === 32;
export const empreinte = (jeton: string) => createHash('sha256').update(jeton).digest('hex');
/** Le document et le dossier sont liés au contenu : un fichier déplacé sur une autre personne ne s'ouvre pas. */
export function chiffrer(b: Buffer, id: string, dossier: string): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', cle(), iv).setAAD(Buffer.from(`${id}:${dossier}`)), t = Buffer.concat([c.update(b), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), t]).toString('base64');
}
export function dechiffrer(ferme: string, id: string, dossier: string): Buffer {
  const b = Buffer.from(ferme, 'base64'), d = createDecipheriv('aes-256-gcm', cle(), b.subarray(0, 12)).setAAD(Buffer.from(`${id}:${dossier}`)).setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]);
}
/** Le vrai type du fichier, lu dans ses premiers octets : le nom et le type annoncés ne comptent pas. */
export const typeReel = (b: Buffer) => (b.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'image/jpeg' : b.subarray(0, 5).toString('latin1') === '%PDF-' ? 'application/pdf' : null);

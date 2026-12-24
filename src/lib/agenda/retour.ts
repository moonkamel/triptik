export const COOKIE = 'triptik-agenda';
/** Adresse à déclarer chez Google. Google refuse toute adresse qui n'y figure pas. */
export const adresseRetour = (hote: string) => `${/^(localhost|127\.0\.0\.1)(:|$)/.test(hote) ? 'http' : 'https'}://${hote}/api/agenda/retour`;

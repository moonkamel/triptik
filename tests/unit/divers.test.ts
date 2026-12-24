import { expect, it } from 'vitest';
import { blocageSms, dateLongue, estFerie, heure, instantParis, ouvresEntre, plusOuvres } from '@/lib/dates';
import { compterSms, economiser, lienSms, remplir } from '@/lib/messages';
import { versCsv } from '@/lib/csv';

it('jours fériés, dont Pâques 2027', () => {
  expect(['2027-03-29', '2027-05-06', '2027-05-17', '2027-01-01', '2026-12-25'].every(estFerie)).toBe(true);
  expect(estFerie('2027-03-30')).toBe(false); expect(estFerie('2026-04-06')).toBe(true);
});
it('jours ouvrés', () => {
  expect(plusOuvres('2027-03-26', 1)).toBe('2027-03-30'); expect(plusOuvres('2027-02-08', -1)).toBe('2027-02-05'); expect(ouvresEntre('2027-03-26', '2027-03-30')).toBe(1);
});
it('horaires des SMS à Paris, été comme hiver', () => {
  const b = (j: string, h: string) => blocageSms(new Date(instantParis(j, h)));
  expect(b('2027-01-04', '08:59')).toContain('9h'); expect(b('2027-01-04', '09:00')).toBeNull(); expect(b('2027-07-05', '18:59')).toBeNull();
  expect(b('2027-07-05', '19:00')).toContain('19h'); expect(b('2027-01-09', '10:00')).toContain('week-end'); expect(b('2027-03-29', '10:00')).toContain('férié');
});
it('dates en français', () => { expect(dateLongue('2027-03-01')).toBe('lundi 1er mars'); expect(heure(instantParis('2027-02-08', '09:00'))).toBe('9h'); expect(heure(instantParis('2027-02-08', '13:30'))).toBe('13h30'); });
it('variable vide : signalée', () => { expect(remplir('Bonjour {prenom}, au {telephone_equipe}', { prenom: 'Ana' }).manque).toEqual(["le téléphone de l'équipe (Réglages)"]); expect(remplir('Fin. {date_convocation_si_integre} Merci', {})).toEqual({ texte: 'Fin. Merci', manque: [] }); });
it('SMS facturés', () => {
  expect(compterSms('a'.repeat(160)).sms).toBe(1); expect(compterSms('a'.repeat(161)).sms).toBe(2); expect(compterSms('ç' + 'a'.repeat(70)).sms).toBe(2);
  expect(economiser('À bientôt, le français «été» ’')).toBe('A bientot, le francais "été" \''); expect(compterSms(economiser('À bientôt français')).special).toBe(false);
});
it('lien SMS', () => expect(lienSms('+33612345678', 'Ça va ?\nOui')).toBe('sms:+33612345678?&body=%C3%87a%20va%20%3F%0AOui'));
it('CSV protégé contre les formules', () => {
  const c = versCsv(['a'], [['=1+1'], ['+33612345678'], ['@x'], ['-2'], [-2], ['a;b"c']]);
  expect(c).toBe('\ufeffa\r\n\'=1+1\r\n\'+33612345678\r\n\'@x\r\n\'-2\r\n-2\r\n"a;b""c"\r\n');
});

// Aide à ne pas écrire ce que l'outil ne doit pas contenir. La base refuse aussi les numéros de sécurité sociale.
const NIR = /(^|\D)[12][ .-]?\d{2}[ .-]?(0[1-9]|1[0-2]|[2-9]\d)[ .-]?(\d{2}|2[AB])[ .-]?\d{3}[ .-]?\d{3}([ .-]?\d{2})?(\D|$)/i;
const SANTE = /\b(handicap\w*|mdph|aah|rqth|invalidit\w*|maladies?|malades?|enceinte|grossesse|cancer|diab[eè]te|vih|sida|d[ée]pressi\w*|psychiatr\w*|psycholog\w*|psy|m[ée]dicaments?|hospitalis\w*|h[ôo]pital|diagnosti\w*|chirurg\w*|op[ée]ration m[ée]dicale|traitement m[ée]dical|addiction|trauma\w*)/i;
const NEUTRE = /assurance[- ]maladie|compl[ée]mentaire sant[ée]/gi;
const SECRET = /\b(mot de passe|mdp\b|code secret|identifiant.{0,12}:)/i;
export function vigilance(t: string): { bloque: boolean; texte: string } | null {
  if (NIR.test(t)) return { bloque: true, texte: 'Un numéro de sécurité sociale ne doit pas être écrit ici. Retirez-le.' };
  if (SECRET.test(t)) return { bloque: true, texte: 'Un mot de passe ou un identifiant ne doit pas être écrit ici. Retirez-le.' };
  if (SANTE.test(t.replace(NEUTRE, ''))) return { bloque: false, texte: 'Ce texte semble parler de santé. Écrivez seulement ce qui est utile, sans le détail : « rendez-vous administratif », par exemple.' };
  return null;
}

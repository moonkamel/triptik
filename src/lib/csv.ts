/** Écrit un CSV pour Excel. Une cellule qui commence comme une formule est neutralisée. */
export function versCsv(entetes: string[], lignes: (string | number | null | undefined)[][]): string {
  const cellule = (v: string | number | null | undefined) => {
    let s = v == null ? '' : String(v);
    if (typeof v !== 'number' && /^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[";\n\r,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\ufeff' + [entetes, ...lignes].map((l) => l.map(cellule).join(';')).join('\r\n') + '\r\n';
}
export function telecharger(nom: string, contenu: string, type = 'text/csv;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenu], { type }));
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Photo réduite dans le téléphone : envoi plus rapide, et le lieu de la prise de vue disparaît du fichier. */
export async function alleger(f: File, max = 2200): Promise<Blob> {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.82)); if (!b) throw new Error('IMAGE'); return b;
  } finally { URL.revokeObjectURL(url); }
}

import type { Image4 } from './scanner';
/** Lit une photo et la réduit. Le lieu de la prise de vue et le modèle du téléphone ne sont pas repris. */
export async function ouvrirPhoto(f: File, max = 2600): Promise<Image4> {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d', { willReadFrequently: true })!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
    return { l: c.width, h: c.height, p: x.getImageData(0, 0, c.width, c.height).data as Uint8ClampedArray };
  } finally { URL.revokeObjectURL(url); }
}
/** Fichier JPEG, un peu plus compressé si besoin pour passer sous la limite d'envoi. */
export async function enJpeg(im: Image4, limite = 3.8e6): Promise<Blob> {
  const c = document.createElement('canvas'); c.width = im.l; c.height = im.h; c.getContext('2d')!.putImageData(new ImageData(im.p as Uint8ClampedArray<ArrayBuffer>, im.l, im.h), 0, 0);
  let b: Blob | null = null; for (const q of [0.86, 0.75, 0.6]) { b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q)); if (b && b.size <= limite) break; }
  if (!b) throw new Error('IMAGE'); return b;
}

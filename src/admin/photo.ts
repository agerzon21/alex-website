/** A photo to send along: made as small as WhatsApp and Instagram show it anyway, as a JPG, because they take few other kinds. */
export interface Photo { data: string; url: string }
export async function photoOf(file: File): Promise<Photo> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = src;
    await img.decode().catch(() => { throw new Error(`${file.name} could not be opened. Choose a JPG or PNG.`); });
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'), x = c.getContext('2d')!;
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.85);
    return { url, data: url.slice(url.indexOf(',') + 1) };
  } finally { URL.revokeObjectURL(src); }
}

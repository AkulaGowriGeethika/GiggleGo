export async function compressImageToDataUrl(
  file: File,
  maxDimension = 640,
  quality = 0.72,
): Promise<{ dataUrl: string; mimeType: 'image/jpeg' | 'image/webp' }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Image is too large. Please pick a photo under 8 MB.');
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to process image in this browser.');
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  let dataUrl = canvas.toDataURL('image/webp', quality);
  let mimeType: 'image/jpeg' | 'image/webp' = 'image/webp';
  if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 235000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    mimeType = 'image/jpeg';
  }
  if (dataUrl.length > 245000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.45);
    mimeType = 'image/jpeg';
  }
  if (dataUrl.length > 248000) {
    throw new Error('Compressed photo is still too large. Please try a simpler image.');
  }

  return { dataUrl, mimeType };
}

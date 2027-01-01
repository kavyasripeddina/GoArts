// Prepares an ID photo or PDF for upload. Phone photos are often 5 to 12 MB, so they are scaled down here.
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_SIDE = 2000;

const readAsDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('That file could not be read. Please try another one.'));
    reader.readAsDataURL(blob);
  });

const loadImage = (url) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That photo could not be opened. Please use a JPG, PNG or WEBP photo, or a PDF.'));
    img.src = url;
  });

export async function prepareIdFile(file) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (file.size > MAX_BYTES) throw new Error('This PDF is over 3 MB. Please upload a smaller one, or a photo of your ID.');
    // Some phones leave the type out, and the server checks the contents anyway
    return { dataUrl: await readAsDataUrl(new Blob([file], { type: 'application/pdf' })), name: file.name, isImage: false };
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.85), name: file.name, isImage: true };
  } finally {
    URL.revokeObjectURL(url);
  }
}

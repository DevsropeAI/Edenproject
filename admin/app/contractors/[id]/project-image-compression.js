'use client';

const MAX_BYTES = 250 * 1024;
const MAX_DIMENSION = 1600;

export async function compressProjectImage(file,options={}) {
  const MAX_BYTES=options.maxBytes??250*1024;
  const MAX_DIMENSION=options.maxDimension??1600;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Unsupported project image format.');
  }

  const url = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');

  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const width = image.naturalWidth;
    const height = image.naturalHeight;

    if (!width || !height) {
      throw new Error('Invalid project image.');
    }

    if (
      file.size <= MAX_BYTES &&
      Math.max(width, height) <= MAX_DIMENSION
    ) {
      return file;
    }

    let scale = Math.min(
      1,
      MAX_DIMENSION / Math.max(width, height)
    );

    const context = canvas.getContext('2d');

    if (!context) {
      throw new Error('Image compression is unavailable.');
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';

    for (let attempt = 0; attempt < 8; attempt++) {
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));

      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';

      context.drawImage(
        image, 0, 0, canvas.width, canvas.height
      );

      for (const quality of [0.85, 0.78, 0.70, 0.62]) {
        const blob = await new Promise(resolve =>
          canvas.toBlob(resolve, 'image/webp', quality)
        );

        if (!blob || blob.type !== 'image/webp') {
          throw new Error('WebP compression is unavailable.');
        }

        if (blob.size <= MAX_BYTES) {
          return new File(
            [blob],
            file.name.replace(/\.[^.]+$/, '') + '.webp',
            { type: 'image/webp' }
          );
        }
      }

      scale *= 0.8;
    }

    throw new Error(
      'Could not optimize this project photo. Try a smaller image.'
    );
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0;
    canvas.height = 0;
  }
}

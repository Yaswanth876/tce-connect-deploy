const path = require('path');
const { Readable } = require('stream');
const mongoose = require('mongoose');

const MAX_POSTER_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Map([
  ['image/jpeg', 'image/jpeg'],
  ['image/jpg', 'image/jpeg'],
  ['image/png', 'image/png'],
]);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);
const BUCKET_NAME = 'posters';

function getBucket() {
  if (!mongoose.connection?.db) {
    throw new Error('Database connection unavailable');
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: BUCKET_NAME });
}

function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) return null;
  // JPEG magic bytes: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  return null;
}

function posterError(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function parsePosterPayload(poster) {
  if (!poster || typeof poster !== 'object') {
    throw posterError('Event poster is required');
  }

  const rawData = typeof poster.data === 'string' ? poster.data.trim() : '';
  const filename = typeof poster.filename === 'string' ? poster.filename.trim() : '';
  const rawMime = typeof poster.mimeType === 'string' ? poster.mimeType.trim().toLowerCase() : '';

  if (!rawData) {
    throw posterError('Event poster image data is required');
  }

  let dataUrlMime = '';
  let base64Body = rawData;
  const dataUrlMatch = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i.exec(rawData);
  if (dataUrlMatch) {
    dataUrlMime = dataUrlMatch[1].toLowerCase();
    base64Body = dataUrlMatch[2].replace(/\s+/g, '');
  } else {
    base64Body = rawData.replace(/\s+/g, '');
  }

  const declaredMime = ALLOWED_MIME_TYPES.get(rawMime || dataUrlMime);
  if (!declaredMime) {
    throw posterError('Only JPG, JPEG, and PNG poster images are allowed');
  }

  if (filename) {
    const ext = path.extname(filename).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw posterError('Poster file extension must be .jpg, .jpeg, or .png');
    }
  }

  if (!/^[a-z0-9+/]+={0,2}$/i.test(base64Body) || base64Body.length % 4 !== 0) {
    throw posterError('Invalid poster image encoding');
  }

  const buffer = Buffer.from(base64Body, 'base64');
  if (!buffer.length) {
    throw posterError('Poster image file is empty');
  }
  if (buffer.length > MAX_POSTER_BYTES) {
    throw posterError('Poster file exceeds the 5 MB size limit');
  }

  const detectedMime = detectImageType(buffer);
  if (!detectedMime || detectedMime !== declaredMime) {
    throw posterError('Uploaded file content does not match a valid JPG or PNG image');
  }

  const safeExtension = detectedMime === 'image/png' ? '.png' : '.jpg';
  const safeBase = filename
    ? path.basename(filename, path.extname(filename)).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60) || 'poster'
    : 'poster';

  return {
    buffer,
    mimeType: detectedMime,
    filename: `${safeBase}${safeExtension}`,
  };
}

function uploadPoster({ buffer, mimeType, filename }) {
  const bucket = getBucket();
  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(filename, {
      contentType: mimeType,
      metadata: { mimeType, size: buffer.length },
    });
    uploadStream.once('error', reject);
    uploadStream.once('finish', () => {
      resolve({
        fileId: uploadStream.id,
        url: `/api/events/posters/${uploadStream.id}`,
      });
    });
    Readable.from(buffer).pipe(uploadStream);
  });
}

async function deletePoster(fileId) {
  if (!fileId) return;
  try {
    const objectId = typeof fileId === 'string' ? new mongoose.Types.ObjectId(fileId) : fileId;
    await getBucket().delete(objectId);
  } catch {
    // Ignore missing files during cleanup
  }
}

async function findPosterMeta(fileId) {
  const objectId = new mongoose.Types.ObjectId(fileId);
  const files = await getBucket().find({ _id: objectId }).limit(1).toArray();
  return files[0] || null;
}

function openPosterStream(fileId) {
  const objectId = new mongoose.Types.ObjectId(fileId);
  return getBucket().openDownloadStream(objectId);
}

module.exports = {
  MAX_POSTER_BYTES,
  BUCKET_NAME,
  parsePosterPayload,
  uploadPoster,
  deletePoster,
  findPosterMeta,
  openPosterStream,
};

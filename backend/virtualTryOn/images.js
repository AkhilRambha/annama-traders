import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_MODEL_IMAGE_BYTES = 7 * 1024 * 1024;
export const MAX_RESULT_BYTES = 6 * 1024 * 1024;

const allowedFormats = new Set(["jpeg", "png", "webp"]);

export async function normalizeTryOnImage(
  input,
  { maxInputBytes = MAX_UPLOAD_BYTES, maxOutputBytes = MAX_MODEL_IMAGE_BYTES } = {},
) {
  if (!Buffer.isBuffer(input) || input.length === 0 || input.length > maxInputBytes) {
    throw new Error("Image size is invalid.");
  }

  const image = sharp(input, { limitInputPixels: 40_000_000, failOn: "error" });
  const metadata = await image.metadata();
  if (
    !allowedFormats.has(metadata.format)
    || !metadata.width
    || !metadata.height
    || metadata.width < 256
    || metadata.height < 256
    || metadata.width > 8_000
    || metadata.height > 8_000
  ) {
    throw new Error("Image format or dimensions are unsupported.");
  }

  const normalized = await image
    .rotate()
    .resize({ width: 1536, height: 2048, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();

  if (normalized.length > maxOutputBytes) {
    throw new Error("Normalized image exceeds the model size limit.");
  }

  return { buffer: normalized, mimeType: "image/jpeg" };
}

export function validateCatalogImagePath(path) {
  if (
    typeof path !== "string"
    || !/^catalog\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9_-]{1,128}\.(?:jpe?g|png|webp)$/i.test(path)
  ) {
    throw new Error("Product image is not stored in the approved Firebase Storage catalog path.");
  }
  return path;
}

export async function readResponseWithinLimit(response, maxBytes) {
  const declaredSize = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredSize) && declaredSize > maxBytes) {
    throw new Error("Image response exceeds the allowed size.");
  }

  if (!response.body) {
    throw new Error("Image response is empty.");
  }

  const reader = response.body.getReader();
  const chunks = [];
  let totalSize = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalSize += value.byteLength;
    if (totalSize > maxBytes) {
      await reader.cancel();
      throw new Error("Image response exceeds the allowed size.");
    }
    chunks.push(Buffer.from(value));
  }

  if (totalSize === 0) {
    throw new Error("Image response is empty.");
  }

  return Buffer.concat(chunks, totalSize);
}

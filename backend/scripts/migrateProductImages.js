import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import {
  MAX_UPLOAD_BYTES,
  normalizeTryOnImage,
  readResponseWithinLimit,
  validateCatalogImagePath,
} from "../virtualTryOn/images.js";

const projectId = process.env.GCLOUD_PROJECT || "annammatraders-b3618";
const firebaseConfig = process.env.FIREBASE_CONFIG
  ? JSON.parse(process.env.FIREBASE_CONFIG)
  : {};
const bucketName = process.env.FIREBASE_STORAGE_BUCKET
  || firebaseConfig.storageBucket
  || `${projectId}.firebasestorage.app`;
const applyChanges = process.argv.includes("--apply");
const frontendAssetsDirectory = resolve(fileURLToPath(new URL("../../frontend/src/assets/", import.meta.url)));
const app = initializeApp({
  credential: applicationDefault(),
  projectId,
  storageBucket: bucketName,
});
const db = getFirestore(app);
const bucket = getStorage(app).bucket(bucketName);

function isCurrentBucketUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && url.hostname === "firebasestorage.googleapis.com"
      && url.pathname.startsWith(`/v0/b/${bucket.name}/o/`);
  } catch {
    return false;
  }
}

function getPathFromDownloadUrl(value) {
  if (!isCurrentBucketUrl(value)) return "";
  const url = new URL(value);
  const encodedPath = url.pathname.slice(`/v0/b/${bucket.name}/o/`.length);
  try {
    return validateCatalogImagePath(decodeURIComponent(encodedPath));
  } catch {
    return "";
  }
}

function validateSourceUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Product image URL is invalid.");
  }

  const isApprovedCloudinary = url.hostname === "res.cloudinary.com"
    && url.pathname.startsWith("/yjhf6lsp/image/upload/");
  const isApprovedUnsplash = url.hostname === "images.unsplash.com"
    && url.pathname.startsWith("/photo-");
  if (
    url.protocol !== "https:"
    || url.port
    || url.username
    || url.password
    || (!isApprovedCloudinary && !isApprovedUnsplash)
  ) {
    throw new Error(`Unsupported external product image host: ${url.hostname}`);
  }
  return url;
}

function getLocalAssetPath(value) {
  const prefix = "/src/assets/";
  if (typeof value !== "string" || !value.startsWith(prefix)) return "";

  const relativePath = value.slice(prefix.length);
  if (
    !relativePath
    || relativePath.split(/[\\/]/).some(segment => !segment || segment === "." || segment === "..")
  ) {
    throw new Error("Local product image path is invalid.");
  }

  const fullPath = resolve(frontendAssetsDirectory, relativePath);
  if (!fullPath.startsWith(`${frontendAssetsDirectory}${sep}`)) {
    throw new Error("Local product image path is outside the frontend assets directory.");
  }
  return fullPath;
}

async function downloadSourceImage(value) {
  const localPath = getLocalAssetPath(value);
  if (localPath) {
    let source;
    try {
      source = await readFile(localPath);
    } catch (error) {
      throw new Error(`Local product image could not be read: ${value}`, { cause: error });
    }
    return normalizeTryOnImage(source);
  }

  const url = validateSourceUrl(value);
  const response = await fetch(url, {
    headers: { Accept: "image/jpeg,image/png,image/webp" },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
    throw new Error(`Could not download product image (${response.status}).`);
  }
  const source = await readResponseWithinLimit(response, MAX_UPLOAD_BYTES);
  return normalizeTryOnImage(source);
}

function createDownloadUrl(path, token) {
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
}

async function uploadProductImage(productId, role, imageUrl) {
  const currentPath = getPathFromDownloadUrl(imageUrl);
  if (currentPath) return { url: imageUrl, path: currentPath };

  const localPath = getLocalAssetPath(imageUrl);
  if (!localPath) validateSourceUrl(imageUrl);
  if (!applyChanges) {
    if (localPath) await downloadSourceImage(imageUrl);
    return { url: imageUrl, path: "" };
  }

  const normalized = await downloadSourceImage(imageUrl);
  const digest = createHash("sha256")
    .update(`${productId}\0${role}\0${imageUrl}`)
    .digest("hex");
  const path = `catalog/migrated/${digest}.jpg`;
  validateCatalogImagePath(path);
  const file = bucket.file(path);
  const [exists] = await file.exists();
  let token = randomUUID();

  if (exists) {
    const [metadata] = await file.getMetadata();
    token = metadata.metadata?.firebaseStorageDownloadTokens || token;
    if (!metadata.metadata?.firebaseStorageDownloadTokens) {
      await file.setMetadata({
        metadata: { firebaseStorageDownloadTokens: token },
      });
    }
  } else {
    await file.save(normalized.buffer, {
      resumable: false,
      metadata: {
        contentType: normalized.mimeType,
        cacheControl: "public,max-age=31536000,immutable",
        metadata: { firebaseStorageDownloadTokens: token },
      },
    });
  }

  return { url: createDownloadUrl(path, token), path };
}

async function migrateProduct(productDoc) {
  const product = productDoc.data();
  const updates = {};
  const sourceImage = typeof product.image === "string" ? product.image : "";

  if (sourceImage) {
    const migrated = await uploadProductImage(productDoc.id, "main", sourceImage);
    if (migrated.url !== sourceImage) updates.image = migrated.url;
    if (migrated.path !== product.imageStoragePath) updates.imageStoragePath = migrated.path;
  }

  if (Array.isArray(product.images)) {
    const migratedImages = [];
    const imageStoragePaths = [];
    for (let index = 0; index < product.images.length; index += 1) {
      const image = product.images[index];
      if (typeof image !== "string" || !image) {
        migratedImages.push(image);
        imageStoragePaths.push(product.imageStoragePaths?.[index] || "");
        continue;
      }
      const migrated = await uploadProductImage(productDoc.id, `gallery-${index}`, image);
      migratedImages.push(migrated.url);
      imageStoragePaths.push(migrated.path);
    }
    if (JSON.stringify(migratedImages) !== JSON.stringify(product.images)) {
      updates.images = migratedImages;
    }
    if (JSON.stringify(imageStoragePaths) !== JSON.stringify(product.imageStoragePaths || [])) {
      updates.imageStoragePaths = imageStoragePaths;
    }
  }

  if (!Object.keys(updates).length) return false;
  if (applyChanges) await productDoc.ref.update(updates);
  return true;
}

async function main() {
  const snapshot = await db.collection("products").get();
  let changed = 0;
  let failed = 0;

  for (const productDoc of snapshot.docs) {
    try {
      if (await migrateProduct(productDoc)) changed += 1;
    } catch (error) {
      failed += 1;
      console.error(`Failed to migrate product ${productDoc.id}:`, error);
    }
  }

  console.log(
    `${applyChanges ? "Migration run" : "Dry run"}: ${changed} product(s) ${applyChanges ? "updated" : "need migration"}; ${failed} failed.`,
  );
  if (!applyChanges) {
    console.log("Review the results, then rerun with --apply to upload images and update Firestore.");
  }
  if (failed) process.exitCode = 1;
}

main().catch(error => {
  console.error("Product image migration could not be completed:", error);
  process.exitCode = 1;
});

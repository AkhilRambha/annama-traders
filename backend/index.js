import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { setGlobalOptions } from "firebase-functions/v2";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import {
  MAX_MODEL_IMAGE_BYTES,
  MAX_RESULT_BYTES,
  MAX_UPLOAD_BYTES,
  normalizeTryOnImage,
  validateCatalogImagePath,
} from "./virtualTryOn/images.js";
import { createVertexTryOnProvider } from "./virtualTryOn/provider.js";
import { getRecentTryOnAttempts } from "./virtualTryOn/quota.js";
import { generateVirtualTryOn } from "./virtualTryOn/service.js";

initializeApp();
setGlobalOptions({ region: "us-central1" });

const db = getFirestore();
const auth = getAuth();
const firebaseRuntimeConfig = JSON.parse(process.env.FIREBASE_CONFIG || "{}");
const vertexTryOnProvider = createVertexTryOnProvider({
  projectId: process.env.GCLOUD_PROJECT || firebaseRuntimeConfig.projectId,
});
const tryOnBucketName = process.env.FIREBASE_STORAGE_BUCKET || firebaseRuntimeConfig.storageBucket;
const orderStatuses = new Set(["placed", "confirmed", "processing", "shipped", "delivered", "cancelled"]);
const paymentMethods = new Set(["cod", "upi", "card"]);
const TRY_ON_DAILY_LIMIT = 5;
const TRY_ON_WINDOW_MS = 24 * 60 * 60 * 1000;
const ORPHAN_UPLOAD_RETENTION_MS = 60 * 60 * 1000;
const TRY_ON_CONSENT_VERSION = "try-on-consent-v1";

function getTryOnBucket() {
  if (!tryOnBucketName) {
    throw new HttpsError("failed-precondition", "Firebase Cloud Storage is not configured for try-on.");
  }
  return getStorage().bucket(tryOnBucketName);
}

function validateTryOnUploadPath(path, userId) {
  const [folder, ownerId, fileName, ...extra] = typeof path === "string" ? path.split("/") : [];
  if (
    folder !== "tryon-uploads"
    || ownerId !== userId
    || extra.length
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/i.test(fileName || "")
  ) {
    throw new HttpsError("invalid-argument", "Upload a new photo before generating a try-on.");
  }
  return path;
}

async function reserveTryOnRequest(userId) {
  const usageRef = db.collection("tryOnRateLimits").doc(userId);
  const now = Date.now();
  let remainingGenerations;

  await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(usageRef);
    const usage = snapshot.exists ? snapshot.data() : {};
    const recentAttempts = getRecentTryOnAttempts(usage.attempts, now, TRY_ON_WINDOW_MS);
    if (recentAttempts.length >= TRY_ON_DAILY_LIMIT) {
      throw new HttpsError(
        "resource-exhausted",
        "You have reached the virtual try-on limit. Please try again as earlier attempts expire.",
      );
    }

    transaction.set(usageRef, {
      attempts: [...recentAttempts, Timestamp.fromMillis(now)],
    });
    remainingGenerations = TRY_ON_DAILY_LIMIT - recentAttempts.length - 1;
  });

  return remainingGenerations;
}

async function fetchCatalogImage(bucket, rawPath) {
  let path;
  try {
    path = validateCatalogImagePath(rawPath);
  } catch {
    throw new HttpsError(
      "failed-precondition",
      "This product image is not stored in Firebase Storage yet.",
    );
  }

  const file = bucket.file(path);
  let metadata;
  try {
    [metadata] = await file.getMetadata();
  } catch {
    throw new HttpsError("failed-precondition", "The selected product image is unavailable in Firebase Storage.");
  }

  if (
    Number(metadata.size) > MAX_UPLOAD_BYTES
    || !["image/jpeg", "image/png", "image/webp"].includes(metadata.contentType)
  ) {
    throw new HttpsError("failed-precondition", "The selected product image is too large or invalid.");
  }

  let image;
  try {
    [image] = await file.download();
  } catch {
    throw new HttpsError("unavailable", "The product image could not be loaded. Please try again later.");
  }
  if (image.length > MAX_UPLOAD_BYTES) {
    throw new HttpsError("failed-precondition", "The selected product image is too large.");
  }
  return image;
}

function mapVertexError(error) {
  if (error.status === 401 || error.status === 403) {
    return new HttpsError(
      "failed-precondition",
      "Vertex AI is not enabled or the Functions service account lacks Vertex AI access.",
    );
  }
  if (error.status === 429) {
    return new HttpsError("resource-exhausted", "The try-on service is busy. Please try again shortly.");
  }
  if (error.name === "TimeoutError" || error.name === "AbortError") {
    return new HttpsError("deadline-exceeded", "Try-on generation took too long. Please try again.");
  }
  return new HttpsError("internal", "The virtual try-on could not be completed. Please try again.");
}

export const deleteCustomerAccount = onCall(async request => {
  const userId = request.auth?.uid;
  if (!userId) {
    throw new HttpsError("unauthenticated", "Sign in before deleting your account.");
  }

  const authTime = Number(request.auth.token.auth_time);
  if (!Number.isFinite(authTime) || Date.now() / 1000 - authTime > 5 * 60) {
    throw new HttpsError("failed-precondition", "Please sign in again before deleting your account.");
  }

  const customer = {
    name: "Deleted customer",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
  };
  while (true) {
    const orders = await db.collection("orders")
      .where("userId", "==", userId)
      .limit(400)
      .get();
    if (orders.empty) break;

    const batch = db.batch();
    orders.docs.forEach(order => {
      batch.update(order.ref, {
        customer,
        userId: FieldValue.delete(),
        customerDeleted: true,
        updatedAt: new Date().toISOString(),
      });
    });
    await batch.commit();
  }

  await db.collection("users").doc(userId).delete();
  await db.collection("tryOnRateLimits").doc(userId).delete();
  await auth.deleteUser(userId);
  return { deleted: true };
});

function requiredText(value, field, maxLength = 500) {
  if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
    throw new HttpsError("invalid-argument", `Invalid ${field}.`);
  }
  return value.trim();
}

function validNumber(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new HttpsError("invalid-argument", `Invalid ${field}.`);
  }
  return number;
}

export const createOrder = onCall(async request => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign in before placing an order.");
  }

  const input = request.data?.order;
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new HttpsError("invalid-argument", "Order details are required.");
  }

  const id = requiredText(input.id, "order ID", 80);
  if (!/^AT-\d{13}-[a-z0-9]{8}$/i.test(id)) {
    throw new HttpsError("invalid-argument", "Invalid order ID.");
  }

  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 50) {
    throw new HttpsError("invalid-argument", "An order must contain between 1 and 50 items.");
  }
  const items = input.items.map(item => {
    const quantity = Number(item?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      throw new HttpsError("invalid-argument", "Invalid item quantity.");
    }
    return {
      id: requiredText(String(item.id ?? ""), "product ID", 120),
      name: requiredText(item.name, "product name", 200),
      category: typeof item.category === "string" ? item.category.slice(0, 100) : "",
      price: validNumber(item.price, "item price"),
      quantity,
    };
  });

  const customerInput = input.customer;
  if (!customerInput || typeof customerInput !== "object") {
    throw new HttpsError("invalid-argument", "Shipping details are required.");
  }
  const customer = {
    name: requiredText(customerInput.name, "customer name", 120),
    email: requiredText(customerInput.email, "customer email", 254).toLowerCase(),
    phone: requiredText(customerInput.phone, "customer phone", 20),
    address: requiredText(customerInput.address, "delivery address", 500),
    city: requiredText(customerInput.city, "city", 120),
    state: requiredText(customerInput.state, "state", 120),
    pincode: requiredText(customerInput.pincode, "pincode", 6),
  };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
    throw new HttpsError("invalid-argument", "Enter a valid email address.");
  }
  if (request.auth.token.email && customer.email !== request.auth.token.email.toLowerCase()) {
    throw new HttpsError("invalid-argument", "The order email must match your signed-in account.");
  }
  if (!/^[6-9]\d{9}$/.test(customer.phone.replace(/[\s()-]/g, "").replace(/^\+91/, ""))) {
    throw new HttpsError("invalid-argument", "Enter a valid 10-digit Indian mobile number.");
  }
  if (!/^\d{6}$/.test(customer.pincode)) {
    throw new HttpsError("invalid-argument", "Enter a valid 6-digit pincode.");
  }

  const paymentMethod = requiredText(input.paymentMethod, "payment method", 20);
  if (!paymentMethods.has(paymentMethod)) {
    throw new HttpsError("invalid-argument", "Unsupported payment method.");
  }
  const paymentStatus = requiredText(input.paymentStatus, "payment status", 40);
  if (paymentMethod === "cod" && paymentStatus !== "cod_pending") {
    throw new HttpsError("invalid-argument", "Invalid cash-on-delivery payment status.");
  }
  if (paymentMethod !== "cod" && paymentStatus !== "paid") {
    throw new HttpsError("invalid-argument", "Invalid online payment status.");
  }

  const subtotal = Number(items.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2));
  const submittedSubtotal = validNumber(input.subtotal, "subtotal");
  const shipping = validNumber(input.shipping, "shipping");
  const total = validNumber(input.total, "total");
  if (Math.abs(submittedSubtotal - subtotal) > 0.01 || Math.abs(total - subtotal - shipping) > 0.01) {
    throw new HttpsError("invalid-argument", "Order totals do not match the item details.");
  }

  const order = {
    id,
    items,
    customer,
    subtotal,
    shipping,
    total,
    paymentMethod,
    paymentStatus,
    paymentId: typeof input.paymentId === "string" ? input.paymentId.slice(0, 200) : "",
    orderStatus: "placed",
    createdAt: new Date().toISOString(),
    userId: request.auth.uid,
  };
  const orderRef = db.collection("orders").doc(id);
  let savedOrder;

  await db.runTransaction(async transaction => {
    const existing = await transaction.get(orderRef);
    if (existing.exists) {
      const previous = existing.data();
      const sameOwner = request.auth
        ? previous.userId === request.auth.uid
        : !previous.userId && previous.customer?.email === customer.email;
      if (!sameOwner || previous.total !== total) {
        throw new HttpsError("already-exists", "This order ID has already been used.");
      }
      savedOrder = previous;
      return;
    }
    transaction.create(orderRef, order);
    savedOrder = order;
  });

  return { order: savedOrder };
});

export const updateOrderStatus = onCall(async request => {
  if (request.auth?.token.admin !== true) {
    throw new HttpsError("permission-denied", "Administrator access is required.");
  }

  const orderId = requiredText(request.data?.orderId, "order ID", 80);
  const orderStatus = requiredText(request.data?.orderStatus, "order status", 40);
  if (!orderStatuses.has(orderStatus)) {
    throw new HttpsError("invalid-argument", "Unsupported order status.");
  }

  const orderRef = db.collection("orders").doc(orderId);
  const orderSnapshot = await orderRef.get();
  if (!orderSnapshot.exists) {
    throw new HttpsError("not-found", "Order not found.");
  }
  await orderRef.update({ orderStatus, updatedAt: new Date().toISOString() });
  return { orderId, orderStatus };
});

export const generateSareeVirtualTryOn = onCall({
  enforceAppCheck: true,
  timeoutSeconds: 180,
  memory: "1GiB",
  maxInstances: 3,
  concurrency: 3,
}, async request => {
  const userId = request.auth?.uid;
  if (!userId) {
    throw new HttpsError("unauthenticated", "Sign in before using virtual try-on.");
  }
  if (
    request.data?.consentAccepted !== true
    || request.data?.consentVersion !== TRY_ON_CONSENT_VERSION
  ) {
    throw new HttpsError("failed-precondition", "Your consent is required to process this photo.");
  }

  const productId = requiredText(request.data?.productId, "product ID", 150);
  if (productId.includes("/")) {
    throw new HttpsError("invalid-argument", "Invalid product ID.");
  }
  const imageStoragePath = request.data?.imageStoragePath;
  if (typeof imageStoragePath !== "string") {
    throw new HttpsError("invalid-argument", "Choose a product image for the try-on.");
  }
  const uploadPath = validateTryOnUploadPath(request.data?.uploadPath, userId);
  const bucket = getTryOnBucket();
  const uploadFile = bucket.file(uploadPath);

  try {
    let uploadMetadata;
    try {
      [uploadMetadata] = await uploadFile.getMetadata();
    } catch (error) {
      if (Number(error.code) === 404) {
        throw new HttpsError("not-found", "Your uploaded photo has expired. Please upload it again.");
      }
      throw new HttpsError("unavailable", "Your uploaded photo could not be read. Please try again.");
    }

    if (
      Number(uploadMetadata.size) > MAX_UPLOAD_BYTES
      || !["image/jpeg", "image/png", "image/webp"].includes(uploadMetadata.contentType)
    ) {
      throw new HttpsError("invalid-argument", "Upload a JPEG, PNG, or WebP photo under 10 MB.");
    }

    let sourcePersonImage;
    try {
      [sourcePersonImage] = await uploadFile.download();
    } catch {
      throw new HttpsError("unavailable", "Your uploaded photo could not be downloaded. Please try again.");
    }

    let personImage;
    try {
      personImage = await normalizeTryOnImage(sourcePersonImage);
    } catch {
      throw new HttpsError(
        "invalid-argument",
        "The photo is invalid or too small. Use a clear JPEG, PNG, or WebP image at least 256 × 256 pixels.",
      );
    }

    const productSnapshot = await db.collection("products").doc(productId).get();
    if (!productSnapshot.exists) {
      throw new HttpsError("not-found", "This product is no longer available.");
    }
    const product = productSnapshot.data();
    const productImagePaths = [
      product.imageStoragePath,
      ...(Array.isArray(product.imageStoragePaths) ? product.imageStoragePaths : []),
    ].filter(path => typeof path === "string");
    if (!productImagePaths.includes(imageStoragePath)) {
      throw new HttpsError("invalid-argument", "Choose an image belonging to this product.");
    }

    const sourceProductImage = await fetchCatalogImage(bucket, imageStoragePath);
    let productImage;
    try {
      productImage = await normalizeTryOnImage(sourceProductImage);
    } catch {
      throw new HttpsError(
        "failed-precondition",
        "The selected product photo could not be prepared for virtual try-on.",
      );
    }

    const remainingGenerations = await reserveTryOnRequest(userId);
    let generatedImage;
    try {
      generatedImage = await generateVirtualTryOn(vertexTryOnProvider, {
        personImage: personImage.buffer,
        productImage: productImage.buffer,
      });
    } catch (error) {
      logger.error("Vertex virtual try-on request failed.", { status: error.status || null });
      throw mapVertexError(error);
    }

    let resultImage;
    try {
      resultImage = await normalizeTryOnImage(generatedImage.buffer, {
        maxInputBytes: MAX_MODEL_IMAGE_BYTES,
        maxOutputBytes: MAX_RESULT_BYTES,
      });
    } catch {
      logger.error("Vertex virtual try-on returned an invalid image.");
      throw new HttpsError("internal", "The try-on service returned an invalid image. Please try again.");
    }

    return {
      imageBase64: resultImage.buffer.toString("base64"),
      mimeType: resultImage.mimeType,
      remainingGenerations,
    };
  } finally {
    try {
      await uploadFile.delete({ ignoreNotFound: true });
    } catch (error) {
      logger.error("Could not delete temporary virtual try-on upload.", {
        code: error.code || "unknown",
      });
      throw new HttpsError(
        "internal",
        "We could not confirm deletion of your uploaded photo. Please contact support before trying again.",
      );
    }
  }
});

export const cleanupVirtualTryOnUploads = onSchedule({
  schedule: "every 1 hours",
  maxInstances: 1,
}, async () => {
  const bucket = getTryOnBucket();
  const cutoff = Date.now() - ORPHAN_UPLOAD_RETENTION_MS;
  let query = { prefix: "tryon-uploads/", autoPaginate: false, maxResults: 500 };

  while (query) {
    const [files, nextQuery] = await bucket.getFiles(query);
    for (const file of files) {
      try {
        const [metadata] = await file.getMetadata();
        if (Date.parse(metadata.timeCreated) < cutoff) {
          await file.delete({ ignoreNotFound: true });
        }
      } catch (error) {
        logger.error("Could not clean up an abandoned virtual try-on upload.", {
          code: error.code || "unknown",
        });
      }
    }
    query = nextQuery;
  }
});

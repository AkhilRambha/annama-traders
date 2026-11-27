import assert from "node:assert/strict";
import { ReadableStream } from "node:stream/web";
import test from "node:test";
import sharp from "sharp";
import {
  normalizeTryOnImage,
  readResponseWithinLimit,
  validateCatalogImagePath,
} from "./images.js";
import {
  createVertexPredictionPayload,
  createVertexTryOnProvider,
  parseVertexPrediction,
  VERTEX_TRY_ON_MODEL,
} from "./provider.js";
import { getRecentTryOnAttempts } from "./quota.js";
import { generateVirtualTryOn } from "./service.js";
import { getTryOnProductImages, isCatalogStoragePath } from "../../frontend/src/lib/virtualTryOn.js";

test("normalizes accepted images to JPEG and rejects undersized input", async () => {
  const png = await sharp({
    create: {
      width: 320,
      height: 400,
      channels: 3,
      background: { r: 120, g: 40, b: 60 },
    },
  }).png().toBuffer();

  const normalized = await normalizeTryOnImage(png);
  assert.equal(normalized.mimeType, "image/jpeg");
  assert.equal((await sharp(normalized.buffer).metadata()).format, "jpeg");

  const smallPng = await sharp({
    create: {
      width: 128,
      height: 128,
      channels: 3,
      background: { r: 120, g: 40, b: 60 },
    },
  }).png().toBuffer();
  await assert.rejects(normalizeTryOnImage(smallPng), /format or dimensions/);
});

test("catalog image paths must use the Firebase Storage catalog folder", () => {
  assert.equal(
    validateCatalogImagePath("catalog/admin-user/550e8400-e29b-41d4-a716-446655440000.jpg"),
    "catalog/admin-user/550e8400-e29b-41d4-a716-446655440000.jpg",
  );
  assert.throws(
    () => validateCatalogImagePath("site-media/admin-user/image.jpg"),
    /Firebase Storage catalog path/,
  );
  assert.throws(
    () => validateCatalogImagePath("catalog/../private/image.jpg"),
    /Firebase Storage catalog path/,
  );
});

test("try-on references use Firebase image paths for any product type", () => {
  const product = {
    name: "Gold Temple Necklace",
    category: "Jewellery",
    image: "https://firebasestorage.googleapis.com/v0/b/example/o/catalog%2Fadmin%2Fprimary.jpg",
    imageStoragePath: "catalog/admin/primary.jpg",
    images: [
      "https://firebasestorage.googleapis.com/v0/b/example/o/catalog%2Fadmin%2Fdetail.jpg",
      "https://res.cloudinary.com/legacy/image/upload/old.jpg",
    ],
    imageStoragePaths: ["catalog/admin/detail.jpg", ""],
  };

  assert.equal(isCatalogStoragePath(product.imageStoragePath), true);
  assert.deepEqual(
    getTryOnProductImages(product).map(({ storagePath }) => storagePath),
    ["catalog/admin/primary.jpg", "catalog/admin/detail.jpg"],
  );
});

test("reads streamed responses without exceeding the configured byte limit", async () => {
  const response = new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array([1, 2, 3]));
      controller.close();
    },
  }));
  assert.deepEqual(await readResponseWithinLimit(response, 3), Buffer.from([1, 2, 3]));

  const largeResponse = new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array([1, 2, 3, 4]));
      controller.close();
    },
  }));
  await assert.rejects(readResponseWithinLimit(largeResponse, 3), /allowed size/);
});

test("builds the dedicated Vertex virtual try-on request and parses its image response", () => {
  const payload = createVertexPredictionPayload({
    personImage: Buffer.from("person"),
    productImage: Buffer.from("saree"),
  });
  assert.equal(payload.parameters.sampleCount, 1);
  assert.equal(
    Buffer.from(payload.instances[0].personImage.image.bytesBase64Encoded, "base64").toString(),
    "person",
  );
  assert.equal(
    Buffer.from(payload.instances[0].productImages[0].image.bytesBase64Encoded, "base64").toString(),
    "saree",
  );

  const parsed = parseVertexPrediction({
    predictions: [{
      bytesBase64Encoded: Buffer.from("generated").toString("base64"),
      mimeType: "image/png",
    }],
  });
  assert.equal(parsed.mimeType, "image/png");
  assert.equal(parsed.buffer.toString(), "generated");
  assert.equal(VERTEX_TRY_ON_MODEL, "virtual-try-on-001");
  assert.throws(() => parseVertexPrediction({ predictions: [] }), /no supported try-on image/);
});

test("Vertex provider authenticates and returns provider output", async () => {
  let calledUrl;
  let calledOptions;
  const provider = createVertexTryOnProvider({
    projectId: "test-project",
    getAccessToken: async () => "test-access-token",
    fetchImpl: async (url, options) => {
      calledUrl = url;
      calledOptions = options;
      return new Response(JSON.stringify({
        predictions: [{
          bytesBase64Encoded: Buffer.from("generated").toString("base64"),
          mimeType: "image/png",
        }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  });

  const result = await generateVirtualTryOn(provider, {
    personImage: Buffer.from("person"),
    productImage: Buffer.from("saree"),
  });
  assert.match(calledUrl, /publishers\/google\/models\/virtual-try-on-001:predict$/);
  assert.equal(calledOptions.headers.Authorization, "Bearer test-access-token");
  assert.equal(result.buffer.toString(), "generated");
});

test("provider failures retain their HTTP status for safe callable error mapping", async () => {
  const provider = createVertexTryOnProvider({
    projectId: "test-project",
    getAccessToken: async () => "test-access-token",
    fetchImpl: async () => new Response("", { status: 429 }),
  });

  await assert.rejects(
    provider.generate({ personImage: Buffer.from("p"), productImage: Buffer.from("s") }),
    error => error.status === 429,
  );
});

test("daily quota uses a true rolling 24-hour window", () => {
  const now = 100_000_000;
  const attempts = [
    { toMillis: () => now - 24 * 60 * 60 * 1000 - 1 },
    { toMillis: () => now - 23 * 60 * 60 * 1000 },
    { toMillis: () => now - 12 * 60 * 60 * 1000 },
    { toMillis: () => now - 6 * 60 * 60 * 1000 },
    { toMillis: () => now - 2 * 60 * 60 * 1000 },
    { toMillis: () => now - 1 * 60 * 60 * 1000 },
    { toMillis: () => now + 1 },
  ];

  assert.equal(getRecentTryOnAttempts(attempts, now, 24 * 60 * 60 * 1000).length, 5);
});

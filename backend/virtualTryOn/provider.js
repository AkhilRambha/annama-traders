import { GoogleAuth } from "google-auth-library";

export const VERTEX_TRY_ON_MODEL = "virtual-try-on-001";
const CLOUD_PLATFORM_SCOPE = "https://www.googleapis.com/auth/cloud-platform";

export function createVertexPredictionPayload({ personImage, productImage }) {
  return {
    instances: [{
      personImage: { image: { bytesBase64Encoded: personImage.toString("base64") } },
      productImages: [{
        image: { bytesBase64Encoded: productImage.toString("base64") },
      }],
    }],
    parameters: { sampleCount: 1 },
  };
}

export function parseVertexPrediction(body) {
  const prediction = body?.predictions?.[0];
  if (
    typeof prediction?.bytesBase64Encoded !== "string"
    || !prediction.bytesBase64Encoded
    || !["image/png", "image/jpeg"].includes(prediction.mimeType)
  ) {
    throw new Error("Vertex AI returned no supported try-on image.");
  }

  return {
    buffer: Buffer.from(prediction.bytesBase64Encoded, "base64"),
    mimeType: prediction.mimeType,
  };
}

export function createVertexTryOnProvider({
  projectId = process.env.GCLOUD_PROJECT,
  location = "us-central1",
  fetchImpl = fetch,
  getAccessToken,
} = {}) {
  const auth = getAccessToken ? null : new GoogleAuth({ scopes: [CLOUD_PLATFORM_SCOPE] });

  return {
    async generate(images) {
      if (!projectId) {
        throw new Error("Google Cloud project ID is not configured for Vertex AI.");
      }

      const accessToken = getAccessToken
        ? await getAccessToken()
        : await (await auth.getClient()).getAccessToken();
      if (!accessToken) {
        throw new Error("Vertex AI authentication is unavailable.");
      }

      const endpoint = `https://${location}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${location}/publishers/google/models/${VERTEX_TRY_ON_MODEL}:predict`;
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(createVertexPredictionPayload(images)),
        signal: AbortSignal.timeout(150_000),
      });

      if (!response.ok) {
        const error = new Error("Vertex AI virtual try-on request failed.");
        error.status = response.status;
        throw error;
      }

      return parseVertexPrediction(await response.json());
    },
  };
}

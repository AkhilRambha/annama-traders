export async function generateVirtualTryOn(provider, images) {
  if (typeof provider?.generate !== "function") {
    throw new TypeError("A virtual try-on provider is required.");
  }

  const result = await provider.generate(images);
  if (!Buffer.isBuffer(result?.buffer)) {
    throw new TypeError("The virtual try-on provider returned an invalid image.");
  }

  return result;
}

const catalogPathPattern = /^catalog\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9_-]{1,128}\.(?:jpe?g|png|webp)$/i;

export function isCatalogStoragePath(path) {
  return typeof path === "string" && catalogPathPattern.test(path);
}

export function getTryOnProductImages(product) {
  const candidates = [
    { image: product?.image, storagePath: product?.imageStoragePath },
    ...(Array.isArray(product?.images)
      ? product.images.map((image, index) => ({
        image,
        storagePath: product?.imageStoragePaths?.[index],
      }))
      : []),
  ];
  const seenImages = new Set();
  const result = [];

  for (const candidate of candidates) {
    if (
      typeof candidate.image !== "string"
      || !candidate.image
      || seenImages.has(candidate.image)
    ) continue;

    seenImages.add(candidate.image);
    if (!isCatalogStoragePath(candidate.storagePath)) continue;
    result.push({
      image: candidate.image,
      storagePath: candidate.storagePath,
      index: result.length,
    });
  }

  return result;
}

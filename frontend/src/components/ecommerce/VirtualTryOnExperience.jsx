import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { httpsCallable } from "firebase/functions";
import { deleteObject, ref, uploadBytes } from "firebase/storage";
import {
  ArrowRight,
  Camera,
  Check,
  ImagePlus,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { appCheckConfigured, functions, storage } from "@/lib/firebase";
import { getTryOnProductImages } from "@/lib/virtualTryOn";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const CONSENT_VERSION = "try-on-consent-v1";
const steps = ["Upload Photo", "Select Product", "Generate Look", "Preview & Shop"];

function getImageMime(file) {
  return file.slice(0, 12).arrayBuffer().then(buffer => {
    const bytes = new Uint8Array(buffer);
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
    if (bytes.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10") return "image/png";
    if (
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
      && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    ) return "image/webp";
    return "";
  });
}

function decodeBase64Image(value) {
  const binary = window.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function getCroppedJpeg(file, horizontalPosition, verticalPosition) {
  return createImageBitmap(file).then(bitmap => new Promise((resolve, reject) => {
    const canvas = document.createElement("canvas");
    const outputWidth = 768;
    const outputHeight = 1024;
    const outputAspect = outputWidth / outputHeight;
    const sourceAspect = bitmap.width / bitmap.height;
    let cropWidth = bitmap.width;
    let cropHeight = bitmap.height;
    let sourceX = 0;
    let sourceY = 0;

    if (sourceAspect > outputAspect) {
      cropWidth = bitmap.height * outputAspect;
      sourceX = (bitmap.width - cropWidth) * horizontalPosition;
    } else {
      cropHeight = bitmap.width / outputAspect;
      sourceY = (bitmap.height - cropHeight) * verticalPosition;
    }

    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      reject(new Error("Photo editing is unavailable in this browser."));
      return;
    }

    context.drawImage(
      bitmap,
      sourceX,
      sourceY,
      cropWidth,
      cropHeight,
      0,
      0,
      outputWidth,
      outputHeight,
    );
    bitmap.close();
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error("Your photo could not be prepared. Please choose another image."));
    }, "image/jpeg", 0.9);
  }));
}

export function VirtualTryOnExperience({
  product,
  firebaseUser,
  onBusyChange,
  onAddToCart,
}) {
  const uploadInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [resultBlob, setResultBlob] = useState(null);
  const [generatedUrl, setGeneratedUrl] = useState("");
  const [horizontalPosition, setHorizontalPosition] = useState(0.5);
  const [verticalPosition, setVerticalPosition] = useState(0.5);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [remainingGenerations, setRemainingGenerations] = useState(null);
  const [photoUrl, setPhotoUrl] = useState("");

  const productImages = useMemo(() => getTryOnProductImages(product), [product]);
  const selectedProductImage = productImages.find(reference => reference.index === selectedImageIndex);

  useEffect(() => {
    if (!productImages.some(reference => reference.index === selectedImageIndex)) {
      setSelectedImageIndex(productImages[0]?.index ?? 0);
    }
  }, [productImages, selectedImageIndex]);

  useEffect(() => {
    if (!photoFile) {
      setPhotoUrl("");
      return undefined;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  useEffect(() => {
    if (!resultBlob) {
      setGeneratedUrl("");
      return undefined;
    }
    const url = URL.createObjectURL(resultBlob);
    setGeneratedUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [resultBlob]);

  useEffect(() => {
    onBusyChange(isGenerating);
  }, [isGenerating, onBusyChange]);

  const currentStep = resultBlob ? 4 : isGenerating ? 3 : photoFile ? 2 : 1;
  const isInStock = product.stock !== 0 && product.availability !== false && product.isAvailable !== false;

  async function acceptPhoto(file) {
    setErrorMessage("");
    setResultBlob(null);
    setRemainingGenerations(null);
    setConsentAccepted(false);

    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMessage("Choose a photo smaller than 10 MB.");
      return;
    }

    try {
      const actualMime = await getImageMime(file);
      if (!["image/jpeg", "image/png", "image/webp"].includes(actualMime)) {
        setErrorMessage("Use a valid JPEG, PNG, or WebP photograph.");
        return;
      }
      if (file.type && file.type !== actualMime) {
        setErrorMessage("The selected file type does not match the photo content.");
        return;
      }

      const bitmap = await createImageBitmap(file);
      const { width, height } = bitmap;
      bitmap.close();
      if (width < 256 || height < 256 || width > 8_000 || height > 8_000 || width * height > 40_000_000) {
        setErrorMessage("Choose a clear photo at least 256 × 256 pixels and no larger than 8,000 pixels per side.");
        return;
      }

      setPhotoFile(file);
      setHorizontalPosition(0.5);
      setVerticalPosition(0.5);
    } catch {
      setErrorMessage("This photo could not be opened. Please choose a different image.");
    }
  }

  async function handleGenerate() {
    if (!firebaseUser) {
      setErrorMessage("Sign in to use virtual try-on.");
      return;
    }
    if (!appCheckConfigured) {
      setErrorMessage("Virtual try-on security is not configured for this site yet.");
      return;
    }
    if (!photoFile || !consentAccepted) return;
    if (!selectedProductImage) {
      setErrorMessage("This product needs an image uploaded to Firebase Storage before try-on can be generated.");
      return;
    }

    setErrorMessage("");
    setIsGenerating(true);
    setStatusMessage("Preparing your photo…");
    let uploadPath = "";

    try {
      const croppedPhoto = await getCroppedJpeg(photoFile, horizontalPosition, verticalPosition);
      if (croppedPhoto.size > MAX_UPLOAD_BYTES) {
        throw new Error("The prepared photo is too large. Adjust the image and try again.");
      }

      uploadPath = `tryon-uploads/${firebaseUser.uid}/${crypto.randomUUID()}.jpg`;
      const photoRef = ref(storage, uploadPath);
      setStatusMessage("Uploading your photo securely…");
      await uploadBytes(photoRef, croppedPhoto, {
        contentType: "image/jpeg",
        cacheControl: "no-store",
      });

      setStatusMessage("Creating your virtual look…");
      const generateTryOn = httpsCallable(functions, "generateSareeVirtualTryOn", { timeout: 180_000 });
      const response = await generateTryOn({
        productId: String(product.id),
        imageStoragePath: selectedProductImage.storagePath,
        uploadPath,
        consentAccepted: true,
        consentVersion: CONSENT_VERSION,
      });
      const { imageBase64, mimeType, remainingGenerations: remaining } = response.data || {};
      if (typeof imageBase64 !== "string" || !["image/jpeg", "image/png"].includes(mimeType)) {
        throw new Error("The try-on service returned an invalid preview. Please try again.");
      }

      setResultBlob(new Blob([decodeBase64Image(imageBase64)], { type: mimeType }));
      setRemainingGenerations(Number.isInteger(remaining) ? remaining : null);
      setStatusMessage("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The virtual try-on could not be completed.");
      setStatusMessage("");
    } finally {
      if (uploadPath) {
        try {
          await deleteObject(ref(storage, uploadPath));
        } catch (error) {
          if (error?.code !== "storage/object-not-found") {
            console.error("Could not remove the temporary try-on upload:", error);
          }
        }
      }
      setIsGenerating(false);
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    void acceptPhoto(event.dataTransfer.files?.[0]);
  }

  return (
    <>
      <header className="border-b border-border bg-background px-5 py-5 pr-14 sm:px-8">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-gold-deep">
          Annamma Traders · AI fitting room
        </p>
        <DialogTitle className="font-serif text-3xl text-primary sm:text-4xl">
        Your Personal Try-On Studio
        </DialogTitle>
        <DialogDescription className="mt-1 text-sm text-muted-foreground">
          Discover your perfect look before you shop.
        </DialogDescription>
        <ol className="mt-5 grid grid-cols-4 gap-2" aria-label="Virtual try-on steps">
          {steps.map((step, index) => {
            const stepNumber = index + 1;
            const isComplete = stepNumber < currentStep;
            const isActive = stepNumber === currentStep;
            return (
              <li
                key={step}
                aria-current={isActive ? "step" : undefined}
                className={`flex min-w-0 items-center gap-2 border-t-2 pt-2 text-[10px] font-medium sm:text-xs ${
                  isActive || isComplete ? "border-gold text-primary" : "border-border text-muted-foreground"
                }`}
              >
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] ${
                  isActive || isComplete ? "bg-primary text-primary-foreground" : "bg-muted"
                }`}>
                  {isComplete ? <Check size={12} /> : stepNumber}
                </span>
                <span className="truncate">{step}</span>
              </li>
            );
          })}
        </ol>
      </header>

      <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 md:p-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)_minmax(0,0.9fr)]">
        <section className="min-w-0 rounded-sm border border-border bg-white p-4 sm:p-5" aria-labelledby="try-on-upload-title">
          <div className="mb-3 flex items-center justify-between">
            <h3 id="try-on-upload-title" className="font-serif text-xl text-primary">Your photo</h3>
            {photoFile && (
              <button
                type="button"
                onClick={() => {
                  setPhotoFile(null);
                  setResultBlob(null);
                  setConsentAccepted(false);
                  setErrorMessage("");
                }}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
              >
                <Trash2 size={14} /> Remove
              </button>
            )}
          </div>

          {photoUrl ? (
            <div className="overflow-hidden rounded-sm border border-border bg-accent/10">
              <div className="aspect-[3/4] overflow-hidden">
                <img
                  src={photoUrl}
                  alt="Preview of your selected photo"
                  className="h-full w-full object-cover"
                  style={{ objectPosition: `${horizontalPosition * 100}% ${verticalPosition * 100}%` }}
                />
              </div>
              <div className="space-y-3 p-3">
                <label className="block text-xs text-muted-foreground">
                  Horizontal framing
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round(horizontalPosition * 100)}
                    onChange={event => {
                      setHorizontalPosition(Number(event.target.value) / 100);
                      setResultBlob(null);
                    }}
                    className="mt-1 block w-full accent-[var(--color-primary)]"
                    aria-label="Adjust horizontal photo framing"
                  />
                </label>
                <label className="block text-xs text-muted-foreground">
                  Vertical framing
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round(verticalPosition * 100)}
                    onChange={event => {
                      setVerticalPosition(Number(event.target.value) / 100);
                      setResultBlob(null);
                    }}
                    className="mt-1 block w-full accent-[var(--color-primary)]"
                    aria-label="Adjust vertical photo framing"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-sm border border-border px-2 py-2 text-xs text-primary hover:border-gold"
                  >
                    <RefreshCw size={13} /> Replace
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-sm border border-border px-2 py-2 text-xs text-primary hover:border-gold"
                  >
                    <Camera size={13} /> Camera
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              onDragOver={event => event.preventDefault()}
              onDrop={handleDrop}
              className="flex aspect-[3/4] flex-col items-center justify-center rounded-sm border border-dashed border-gold-deep/60 bg-accent/10 px-4 text-center"
            >
              <ImagePlus size={32} className="mb-3 text-gold-deep" />
              <p className="font-serif text-lg text-primary">A clear photo, a new perspective</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Drag a photo here, or choose one from your device.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-sm bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
                >
                  <Upload size={14} /> Upload photo
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-sm border border-gold px-3 py-2 text-xs font-semibold text-primary"
                >
                  <Camera size={14} /> Use camera
                </button>
              </div>
            </div>
          )}

          <input
            ref={uploadInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={event => {
              void acceptPhoto(event.target.files?.[0]);
              event.target.value = "";
            }}
            aria-label="Choose a JPEG, PNG, or WebP photo"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="user"
            className="sr-only"
            onChange={event => {
              void acceptPhoto(event.target.files?.[0]);
              event.target.value = "";
            }}
            aria-label="Take a photo with your camera"
          />

          <div className="mt-4 rounded-sm bg-background p-3">
            <p className="text-xs font-semibold text-primary">For the best preview</p>
            <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-muted-foreground">
              <li>• Use a clear, front-facing full-body or three-quarter photo.</li>
              <li>• Choose good lighting and a simple background.</li>
              <li>• Avoid group photos, blur, and obstructed poses.</li>
              <li>• JPEG, PNG, or WebP · 10 MB or less.</li>
            </ul>
          </div>
        </section>

        <section className="flex min-h-[360px] min-w-0 flex-col rounded-sm border border-border bg-maroon-deep p-3 sm:min-h-[520px] sm:p-5" aria-label="Try-on preview">
          <div className="mb-3 flex items-center justify-between text-white">
            <p className="font-serif text-xl">Your preview</p>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-gold">
              <Sparkles size={13} /> AI generated
            </span>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-sm bg-white/5">
            {generatedUrl ? (
              <img src={generatedUrl} alt={`AI try-on preview of ${product.name}`} className="h-full max-h-[620px] w-full object-contain" />
            ) : isGenerating ? (
              <div className="px-6 text-center text-white" role="status" aria-live="polite">
                <LoaderCircle size={38} className="mx-auto mb-4 animate-spin text-gold" />
                <p className="font-serif text-2xl">Creating your look</p>
                <p className="mt-2 text-sm text-white/70">{statusMessage}</p>
                <p className="mt-4 text-xs text-white/50">This can take a little while. Please keep this window open.</p>
              </div>
            ) : (
              <div className="max-w-xs px-6 text-center text-white/80">
                <Sparkles size={34} className="mx-auto mb-4 text-gold" />
                <p className="font-serif text-2xl text-white">Your Personal Try-On Studio</p>
                <p className="mt-2 text-sm leading-relaxed">
                  Your generated look will appear here after you upload a photo and choose a product reference.
                </p>
              </div>
            )}
          </div>
          {generatedUrl && (
            <p className="mt-3 text-center text-[11px] leading-relaxed text-white/70">
              Illustrative AI preview only. Garment and accessory details may differ from the actual product.
            </p>
          )}
          <p className="mt-2 text-[11px] text-muted-foreground">
            Up to 5 generation attempts per signed-in customer in each rolling 24-hour window.
          </p>
        </section>

        <aside className="min-w-0 rounded-sm border border-border bg-white p-4 sm:p-5" aria-labelledby="try-on-product-title">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-gold-deep">Selected product</p>
          <h3 id="try-on-product-title" className="mt-1 font-serif text-2xl text-primary">{product.name}</h3>
          <p className="mt-1 text-sm font-medium text-primary">{product.category}</p>
          {product.price != null && (
            <p className="mt-2 text-sm text-muted-foreground">
              {new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: "INR",
                maximumFractionDigits: 0,
              }).format(Number(product.price))}
            </p>
          )}

          <div className="mt-5 border-t border-border pt-4">
            <h4 className="text-sm font-semibold text-primary">Select a product reference</h4>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Choose the catalog photo that best shows the product details.
            </p>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {productImages.map(({ image, index }) => (
                <button
                  key={`${image}-${index}`}
                  type="button"
                  onClick={() => {
                    setSelectedImageIndex(index);
                    setResultBlob(null);
                  }}
                  aria-label={`Use product reference image ${index + 1}`}
                  aria-pressed={selectedImageIndex === index}
                  className={`relative aspect-[3/4] overflow-hidden rounded-sm border ${
                    selectedImageIndex === index ? "border-gold ring-2 ring-gold/40" : "border-border"
                  }`}
                >
                  <img src={image} alt="" className="h-full w-full object-cover" loading="lazy" />
                  {selectedImageIndex === index && (
                    <span className="absolute bottom-1 right-1 rounded-full bg-primary p-1 text-white">
                      <Check size={11} />
                    </span>
                  )}
                </button>
              ))}
            </div>
            {productImages.length === 0 && (
              <p className="mt-3 rounded-sm border border-gold/50 bg-background p-3 text-xs leading-relaxed text-muted-foreground">
                This product image has not been migrated to Firebase Storage yet. Ask the store administrator to
                migrate or upload the product image before generating a preview.
              </p>
            )}
          </div>

          {product.color && (
            <p className="mt-4 text-xs text-muted-foreground">
              <span className="font-semibold text-primary">Color:</span>{" "}
              {Array.isArray(product.color) ? product.color.join(", ") : product.color}
            </p>
          )}
          {product.fabric && (
            <p className="mt-2 text-xs text-muted-foreground">
              <span className="font-semibold text-primary">Fabric:</span>{" "}
              {Array.isArray(product.fabric) ? product.fabric.join(", ") : product.fabric}
            </p>
          )}

          <div className="mt-5 rounded-sm border border-gold/60 bg-background p-3">
            <p className="flex items-center gap-2 text-xs font-semibold text-primary">
              <ShieldCheck size={15} className="text-gold-deep" /> Your photo and privacy
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Your selected photo and product image are sent to Google Cloud Vertex AI in the United States
              (us-central1) for generation. Google Cloud may retain request data for limited periods under its
              abuse-monitoring terms; see its data-retention policy. The temporary upload is deleted after
              processing; abandoned uploads are swept hourly. The result is returned to this device and is not
              saved to your account.
            </p>
            <a
              href="https://docs.cloud.google.com/gemini-enterprise-agent-platform/resources/zero-data-retention"
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-primary underline underline-offset-2"
            >
              Google Cloud data-retention policy <ArrowRight size={11} />
            </a>
          </div>
        </aside>
      </div>

      <footer className="border-t border-border bg-background px-4 py-3 pb-safe sm:px-6">
        {!firebaseUser ? (
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-xs text-muted-foreground">Sign in to securely try this product.</p>
            <Link to="/account" className="inline-flex items-center gap-2 rounded-sm bg-primary px-5 py-3 text-xs font-semibold uppercase tracking-wider text-primary-foreground">
              Sign in <ArrowRight size={14} />
            </Link>
          </div>
        ) : (
          <>
            <label className="mx-auto flex max-w-5xl cursor-pointer items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={event => setConsentAccepted(event.target.checked)}
                disabled={!photoFile || isGenerating}
                className="mt-0.5 accent-[var(--color-primary)]"
              />
              <span>
                I consent to sending my selected photo and this product image to Google Cloud Vertex AI in the United
                States (us-central1) to generate a virtual try-on preview. I understand Google Cloud may retain
                request data for limited periods under its abuse-monitoring terms, generation attempts may count
                toward the daily limit even if no preview is returned, and the result is illustrative. Garment
                details may change, and jewelry or small accessories may not be placed accurately.
              </span>
            </label>
            {errorMessage && (
              <p className="mx-auto mt-2 max-w-5xl text-xs text-destructive" role="alert">{errorMessage}</p>
            )}
            <p className="mx-auto mt-1 max-w-5xl text-center text-[11px] text-muted-foreground">
            Up to 5 generation attempts per signed-in customer in each rolling 24-hour window.
            </p>
            {remainingGenerations !== null && (
              <p className="mx-auto mt-1 max-w-5xl text-center text-[11px] text-muted-foreground">
                {remainingGenerations} virtual {remainingGenerations === 1 ? "try-on" : "try-ons"} remaining in your current 24-hour window.
              </p>
            )}
            {!appCheckConfigured && (
              <p className="mx-auto mt-1 max-w-5xl text-center text-[11px] text-muted-foreground">
                Secure try-on is unavailable until Firebase App Check is configured.
              </p>
            )}
            <div className="mx-auto mt-3 flex max-w-5xl flex-col-reverse items-center justify-between gap-3 sm:flex-row">
              {generatedUrl && isInStock ? (
                <button
                  type="button"
                  onClick={() => onAddToCart(product)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-sm border border-gold px-5 py-3 text-xs font-semibold uppercase tracking-wider text-primary hover:bg-gold hover:text-white sm:w-auto"
                >
                  <ShoppingBag size={15} /> Shop this product
                </button>
              ) : (
                <p className="text-center text-[11px] text-muted-foreground">
                  {generatedUrl && remainingGenerations === 0
                    ? "You have used today's try-on limit."
                    : "Your photo is only uploaded after you consent and generate."}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  if (resultBlob && remainingGenerations !== 0) setResultBlob(null);
                  void handleGenerate();
                }}
                disabled={!photoFile || !selectedProductImage || !consentAccepted || isGenerating || !appCheckConfigured || (resultBlob && remainingGenerations === 0)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-sm bg-primary px-6 py-3 text-xs font-semibold uppercase tracking-[0.15em] text-primary-foreground shadow-sm transition hover:bg-maroon-deep disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {isGenerating ? <LoaderCircle size={15} className="animate-spin" /> : <Sparkles size={15} />}
                {isGenerating ? "Creating your look…" : generatedUrl ? "Try another look" : "Generate your look"}
              </button>
            </div>
          </>
        )}
      </footer>
    </>
  );
}

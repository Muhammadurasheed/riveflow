import { api } from "@/lib/api";
import type { components } from "@/lib/api/schema";

type SignedUpload = components["schemas"]["SignedUploadResponseDto"];

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_SOURCE_SIZE = 12 * 1024 * 1024;
const MAX_UPLOAD_SIZE = 10 * 1024 * 1024;

export function validateImageFile(file: File) {
  if (!IMAGE_TYPES.has(file.type)) {
    throw new Error("Choose a JPG, PNG, or WebP image.");
  }
  if (file.size > MAX_SOURCE_SIZE) {
    throw new Error("Choose an image smaller than 12 MB.");
  }
}

async function compressImageFile(file: File, maxWidth: number, quality: number): Promise<Blob> {
  validateImageFile(file);

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("This image could not be opened."));
      image.src = objectUrl;
    });

    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing is not available in this browser.");
    context.drawImage(img, 0, 0, width, height);

    const webp = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/webp", quality);
    });
    if (webp?.type === "image/webp") return webp;

    const jpeg = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", quality);
    });
    if (!jpeg) throw new Error("This image could not be prepared for upload.");
    return jpeg;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressImageDataUrl(
  file: File,
  maxWidth = 1080,
  quality = 0.8,
): Promise<string> {
  const blob = await compressImageFile(file, maxWidth, quality);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read compressed image."));
    };
    reader.onerror = () => reject(new Error("Could not read compressed image."));
    reader.readAsDataURL(blob);
  });
}

export async function uploadFlowImage(
  flowId: string,
  file: File,
  maxWidth = 1080,
  quality = 0.8,
): Promise<string> {
  const compressed = await compressImageFile(file, maxWidth, quality);
  if (compressed.size > MAX_UPLOAD_SIZE) {
    throw new Error("This image is still larger than 10 MB after compression. Choose a smaller image.");
  }

  const signed = await api.post<SignedUpload>(`/flows/${flowId}/media/sign-upload`, {
    mimeType: compressed.type,
    sizeBytes: compressed.size,
  });
  const formData = new FormData();
  formData.append("file", compressed, file.name);
  formData.append("api_key", signed.apiKey);
  formData.append("timestamp", String(signed.timestamp));
  formData.append("signature", signed.signature);
  formData.append("folder", signed.folder);
  formData.append("type", signed.deliveryType);
  formData.append("allowed_formats", "jpg,png,webp");

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`,
    { method: "POST", body: formData },
  );
  if (!response.ok) {
    throw new Error("The image could not be uploaded. Check your connection and try again.");
  }

  const result = (await response.json()) as { secure_url?: unknown };
  if (typeof result.secure_url !== "string" || !result.secure_url.startsWith("https://")) {
    throw new Error("The image upload did not return a usable link.");
  }
  return result.secure_url;
}

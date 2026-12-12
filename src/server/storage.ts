import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from "@/lib/config";
import { detectMedia } from "@/lib/media";

/**
 * Stores an uploaded file and returns its public URL.
 * Dev: writes to public/uploads. Swap this function for S3/R2 in production.
 */
export async function saveUpload(file: File, allowed: ("IMAGE" | "VIDEO")[]): Promise<{ url: string; kind: "IMAGE" | "VIDEO" }> {
  const buf = Buffer.from(await file.arrayBuffer());
  const detected = detectMedia(buf);
  if (!detected || !allowed.includes(detected.kind)) {
    throw new UploadError(`Unsupported file "${file.name}". Use JPG, PNG, WEBP${allowed.includes("VIDEO") ? ", MP4 or WEBM" : ""}.`);
  }
  const max = detected.kind === "IMAGE" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (buf.length > max) throw new UploadError(`"${file.name}" is larger than ${Math.round(max / 1024 / 1024)}MB.`);
  const dir = path.join(process.cwd(), "public", "uploads");
  await fs.mkdir(dir, { recursive: true });
  const name = `${crypto.randomUUID()}.${detected.ext}`;
  await fs.writeFile(path.join(dir, name), buf);
  return { url: `/uploads/${name}`, kind: detected.kind };
}

export class UploadError extends Error {}

/** Non-empty File entries for a form field. */
export function filesFrom(form: FormData, field: string): File[] {
  return form.getAll(field).filter((f): f is File => typeof f === "object" && "arrayBuffer" in f && f.size > 0);
}

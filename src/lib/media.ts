/** Detects media type from magic bytes so a renamed .exe can't pass as a .jpg. */
export function detectMedia(buf: Uint8Array): { kind: "IMAGE" | "VIDEO"; ext: string } | null {
  const b = (i: number) => buf[i];
  const ascii = (start: number, len: number) => String.fromCharCode(...buf.slice(start, start + len));
  if (buf.length < 12) return null;
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return { kind: "IMAGE", ext: "jpg" };
  if (b(0) === 0x89 && ascii(1, 3) === "PNG") return { kind: "IMAGE", ext: "png" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return { kind: "IMAGE", ext: "webp" };
  if (ascii(4, 4) === "ftyp") {
    const brand = ascii(8, 4);
    if (/^(avif|avis)/.test(brand)) return { kind: "IMAGE", ext: "avif" };
    if (/^(heic|heix|mif1)/.test(brand)) return null; // HEIC isn't displayable in most browsers
    return { kind: "VIDEO", ext: "mp4" }; // isom, mp42, M4V, qt...
  }
  if (b(0) === 0x1a && b(1) === 0x45 && b(2) === 0xdf && b(3) === 0xa3) return { kind: "VIDEO", ext: "webm" };
  return null;
}

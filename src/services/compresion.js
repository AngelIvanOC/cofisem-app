// ============================================================
// src/services/compresion.js
// Compresión común antes de subir a Storage (plan Free = 1 GB):
//  - Fotos: cualquier formato (incluido HEIC/HEIF de iPhone) → WebP.
//  - Audios: cualquier formato → WebM/Opus mono a 32 kbps (voz).
// Nunca se pierde el archivo: si el navegador no puede comprimir,
// se sube el original tal cual (con su tipo y extensión reales).
// La compresión es con pérdida pero imperceptible para lo que se usa
// (revisar fotos y escuchar la llamada). No hay forma de "regresar" a
// la calidad original al descargar: lo que se guarda es lo que se ve.
// ============================================================
import imageCompression from "browser-image-compression";

const HEIC_BRANDS = ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"];

// Detecta HEIC/HEIF por tipo, extensión o por los bytes ("ftypheic"...).
// iPhone a veces lo manda con type vacío o como image/jpeg falso.
export async function esHeic(file) {
  const tipo = (file.type || "").toLowerCase();
  if (tipo.includes("heic") || tipo.includes("heif")) return true;
  if (/\.(heic|heif)$/i.test(file.name || "")) return true;
  try {
    const cab = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const ftyp = String.fromCharCode(...cab.slice(4, 8));
    const marca = String.fromCharCode(...cab.slice(8, 12)).toLowerCase();
    return ftyp === "ftyp" && HEIC_BRANDS.includes(marca);
  } catch {
    return false;
  }
}

// Convierte HEIC a JPEG con libheif (solo se descarga cuando hace falta).
async function heicAJpeg(file) {
  const { heicTo } = await import("heic-to");
  const blob = await heicTo({ blob: file, type: "image/jpeg", quality: 0.92 });
  const nombre = (file.name || "foto").replace(/\.(heic|heif)$/i, "") + ".jpg";
  return new File([blob], nombre, { type: "image/jpeg" });
}

// Comprime una imagen a WebP. Devuelve { file, tipo, ext } con el tipo
// REAL de lo que se va a subir (antes un HEIC que no se podía comprimir
// se subía con nombre .webp y pesaba 14 veces más).
export async function comprimirImagenWebp(file, { maxSizeMB = 0.4, maxWidthOrHeight = 1200 } = {}) {
  let fuente = file;
  if (await esHeic(file)) {
    try {
      fuente = await heicAJpeg(file);
    } catch (err) {
      console.warn("No se pudo convertir HEIC, se intenta directo:", err);
    }
  }
  try {
    const out = await imageCompression(fuente, {
      maxSizeMB,
      maxWidthOrHeight,
      useWebWorker: true,
      fileType: "image/webp",
    });
    if (out.type === "image/webp") return { file: out, tipo: "image/webp", ext: "webp" };
    // Safari antiguo no codifica WebP: se queda con JPEG comprimido.
    if (out.type === "image/jpeg") return { file: out, tipo: "image/jpeg", ext: "jpg" };
    return { file: out, tipo: out.type || fuente.type, ext: extDeTipo(out.type) };
  } catch {
    // Último recurso: el original, con su tipo y extensión reales.
    return { file: fuente, tipo: fuente.type || "application/octet-stream", ext: extDeTipo(fuente.type, fuente.name) };
  }
}

function extDeTipo(tipo = "", nombre = "") {
  const t = tipo.toLowerCase();
  if (t.includes("webp")) return "webp";
  if (t.includes("jpeg") || t.includes("jpg")) return "jpg";
  if (t.includes("png")) return "png";
  if (t.includes("heic") || t.includes("heif")) return "heic";
  if (t.includes("pdf")) return "pdf";
  const e = (nombre.split(".").pop() || "").toLowerCase();
  return e && e.length <= 5 ? e : "bin";
}

// ── Audio ─────────────────────────────────────────────────────
// 32 kbps mono Opus: la voz queda clara (Opus está hecho para voz) y un
// audio de 5 minutos pasa de ~4-5 MB a ~1.2 MB.
export const AUDIO_BITRATE = 32_000;

// Devuelve { file, tipo, ext, comprimido }. Si el navegador no tiene
// codificador Opus (WebCodecs) o el resultado no es más chico, regresa
// el original sin tocarlo.
export async function comprimirAudio(file, { onProgreso } = {}) {
  const original = { file, tipo: file.type || "audio/webm", ext: extAudio(file), comprimido: false };
  try {
    const mb = await import("mediabunny");
    if (!(await mb.canEncodeAudio("opus"))) return original;

    const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
    const output = new mb.Output({ format: new mb.WebMOutputFormat(), target: new mb.BufferTarget() });
    const conv = await mb.Conversion.init({
      input,
      output,
      video: { discard: true },
      audio: { codec: "opus", bitrate: AUDIO_BITRATE, numberOfChannels: 1, sampleRate: 48000, forceTranscode: true },
    });
    if (!conv.isValid) return original;
    if (onProgreso) conv.onProgress = onProgreso;
    await conv.execute();

    const buf = output.target.buffer;
    if (!buf || buf.byteLength < 1000 || buf.byteLength >= file.size) return original;
    const nombre = (file.name || "audio").replace(/\.[^.]+$/, "") + ".webm";
    return {
      file: new File([buf], nombre, { type: "audio/webm" }),
      tipo: "audio/webm",
      ext: "webm",
      comprimido: true,
    };
  } catch (err) {
    console.warn("No se pudo comprimir el audio, se sube el original:", err);
    return original;
  }
}

function extAudio(file) {
  const nombre = file.name || "";
  if (nombre.includes(".")) return nombre.split(".").pop().toLowerCase();
  const t = (file.type || "").toLowerCase();
  if (t.includes("mp4") || t.includes("m4a") || t.includes("aac")) return "m4a";
  if (t.includes("mpeg") || t.includes("mp3")) return "mp3";
  if (t.includes("wav")) return "wav";
  if (t.includes("ogg")) return "ogg";
  return "webm";
}

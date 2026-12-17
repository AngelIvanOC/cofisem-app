// ============================================================
// src/services/documentacionPoliza.js
// Compresión + subida a Storage de la documentación de la póliza
// (fotos del vehículo, factura, tarjeta de circulación,
// identificación, póliza anterior, otro).
// ============================================================
import { comprimirImagenWebp, esHeic } from "./compresion";
import { supabase } from "../supabaseClient";

export const DOCUMENTACION_BUCKET = "corte-documentacion";
export const MAX_DOCUMENTO_BYTES = 8 * 1024 * 1024;

const COMPRESSION_OPTS = { maxSizeMB: 0.5, maxWidthOrHeight: 1600 };

// Sube un documento a Storage bajo `${basePath}.<ext>`. Limpia otras
// extensiones del mismo basePath para no dejar huérfanos si el usuario
// reemplaza una foto por un PDF (o viceversa).
export async function subirDocumento(basePath, file) {
  // HEIC de iPhone a veces llega sin type: también se trata como imagen.
  const esImagen = file.type?.startsWith("image/") || (await esHeic(file));
  let procesado = file;
  let ext = (file.name.split(".").pop()?.toLowerCase() || "pdf");
  if (esImagen) {
    const r = await comprimirImagenWebp(file, COMPRESSION_OPTS);
    procesado = r.file;
    ext = r.ext;
  }
  const fullPath = `${basePath}.${ext}`;
  const otrasExt = ["webp", "jpg", "jpeg", "png", "heic", "pdf"].filter((e) => e !== ext);
  await supabase.storage.from(DOCUMENTACION_BUCKET).remove(otrasExt.map((e) => `${basePath}.${e}`));
  const { error } = await supabase.storage
    .from(DOCUMENTACION_BUCKET)
    .upload(fullPath, procesado, { contentType: procesado.type || file.type, upsert: true });
  if (error) throw error;
  return fullPath;
}

// Abre el documento en una pestaña nueva vía URL firmada (bucket privado).
export async function verDocumento(path) {
  if (!path) return;
  const { data, error } = await supabase.storage.from(DOCUMENTACION_BUCKET).createSignedUrl(path, 3600);
  if (error) throw error;
  window.open(data.signedUrl, "_blank", "noopener,noreferrer");
}

export async function getDocumentoSignedUrl(path) {
  const { data, error } = await supabase.storage.from(DOCUMENTACION_BUCKET).createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}

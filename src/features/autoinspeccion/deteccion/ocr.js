// ============================================================
// OCR del VIN y del odómetro (Fase 3) con Tesseract.js (Apache 2.0).
// Todo se sirve desde /tesseract (ver scripts/copiar-assets-inspeccion.mjs).
// Es una ayuda: si no se alcanza a leer se avisa, pero no se bloquea.
// ============================================================

let promesa = null;

function cargarWorker() {
  promesa ??= (async () => {
    const { createWorker } = await import("tesseract.js");
    const w = await createWorker("eng", 1, {
      workerPath: "/tesseract/worker.min.js",
      corePath: "/tesseract/core",
      langPath: "/tesseract/lang",
      gzip: true,
    });
    return w;
  })().catch((e) => {
    console.warn("OCR no disponible:", e);
    promesa = null;
    return null;
  });
  return promesa;
}

const conLimite = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);

// Recorte central y escala de grises con contraste: mejora mucho a Tesseract.
function preparar(canvas, recorte = 0.8) {
  const w = Math.round(canvas.width * recorte);
  const h = Math.round(canvas.height * recorte);
  const c = document.createElement("canvas");
  const escala = Math.min(1, 1400 / w);
  c.width = Math.round(w * escala);
  c.height = Math.round(h * escala);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.filter = "grayscale(1) contrast(1.6)";
  ctx.drawImage(canvas, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, 0, 0, c.width, c.height);
  return c;
}

async function leer(canvas, whitelist) {
  const w = await conLimite(cargarWorker(), 20000);
  if (!w) return null;
  await w.setParameters({ tessedit_char_whitelist: whitelist });
  const r = await conLimite(w.recognize(preparar(canvas)), 15000);
  return r?.data?.text ?? null;
}

// En un VIN no existen I, O ni Q: se corrigen las confusiones típicas.
const normalizarVin = (s) =>
  String(s ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/O|Q/g, "0")
    .replace(/I/g, "1");

/** Mejor coincidencia (0–1) de la serie dentro del texto leído. */
export function coincidenciaVin(texto, serie) {
  const t = normalizarVin(texto);
  const s = normalizarVin(serie);
  if (!s || !t) return 0;
  let mejor = 0;
  for (let off = -(s.length - 1); off < t.length; off++) {
    let ok = 0;
    for (let k = 0; k < s.length; k++) {
      const j = off + k;
      if (j >= 0 && j < t.length && t[j] === s[k]) ok++;
    }
    mejor = Math.max(mejor, ok / s.length);
  }
  return mejor;
}

export async function leerVin(canvas, serie) {
  const texto = await leer(canvas, "ABCDEFGHJKLMNPRSTUVWXYZ0123456789IOQ");
  if (texto == null) return null;
  const coincidencia = coincidenciaVin(texto, serie);
  return { texto: texto.trim().slice(0, 200), coincidencia: Number(coincidencia.toFixed(2)), legible: coincidencia >= 0.75 };
}

export async function leerOdometro(canvas) {
  const texto = await leer(canvas, "0123456789., kmKM");
  if (texto == null) return null;
  const numeros = (texto.match(/\d[\d.,]{2,}\d|\d{3,}/g) ?? []).map((n) => Number(n.replace(/[.,]/g, "")));
  const km = numeros.filter((n) => n >= 0 && n < 2_000_000).sort((a, b) => b - a)[0] ?? null;
  return { texto: texto.trim().slice(0, 120), km, legible: km != null };
}

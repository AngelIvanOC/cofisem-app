// ============================================================
// Validaciones de calidad en el navegador (Fase 1):
//   - Poca luz / sobreexpuesta: brillo promedio (luma) del cuadro.
//   - Foto movida: varianza del laplaciano sobre la imagen reducida.
// Los umbrales son iniciales y se calibrarán con fotos reales (Fase 2).
// ============================================================

export const UMBRALES = {
  brilloMin: 45, // 0–255
  brilloMax: 240,
  nitidezMin: 18, // varianza del laplaciano a 320 px de ancho
};

const ANCHO_ANALISIS = 320;
let lienzo = null;

function reducir(fuente, ancho = ANCHO_ANALISIS) {
  const w0 = fuente.videoWidth || fuente.width;
  const h0 = fuente.videoHeight || fuente.height;
  if (!w0 || !h0) return null;
  const w = Math.min(ancho, w0);
  const h = Math.round((h0 / w0) * w);
  lienzo ??= document.createElement("canvas");
  lienzo.width = w;
  lienzo.height = h;
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(fuente, 0, 0, w, h);
  return { data: ctx.getImageData(0, 0, w, h).data, w, h };
}

function grises(data, n) {
  const g = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    g[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }
  return g;
}

/** Solo brillo: barato, para el aviso en vivo. */
export function medirBrillo(fuente) {
  const r = reducir(fuente, 96);
  if (!r) return null;
  const { data, w, h } = r;
  let s = 0;
  const n = w * h;
  for (let p = 0; p < data.length; p += 4) {
    s += 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }
  return s / n;
}

/** Brillo + nitidez del cuadro (video o canvas). */
export function analizarCalidad(fuente) {
  const r = reducir(fuente);
  if (!r) return null;
  const { data, w, h } = r;
  const g = grises(data, w * h);
  let suma = 0;
  for (let i = 0; i < g.length; i++) suma += g[i];
  const brillo = suma / g.length;

  // Laplaciano 4-vecinos; se ignora el borde de 1 px.
  let m = 0;
  let m2 = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l = g[i - w] + g[i + w] + g[i - 1] + g[i + 1] - 4 * g[i];
      m += l;
      m2 += l * l;
      n++;
    }
  }
  const media = m / n;
  const nitidez = m2 / n - media * media;
  return { brillo, nitidez };
}

/** Devuelve el problema principal o null si la foto pasa. */
export function evaluarCalidad({ brillo, nitidez }) {
  if (brillo < UMBRALES.brilloMin)
    return { codigo: "poca_luz", mensaje: "No hay suficiente luz. Busca un lugar más iluminado o enciende las luces." };
  if (brillo > UMBRALES.brilloMax)
    return { codigo: "sobreexpuesta", mensaje: "La foto salió muy clara. Evita que el sol pegue directo a la cámara." };
  if (nitidez < UMBRALES.nitidezMin)
    return { codigo: "borrosa", mensaje: "La foto salió borrosa. Sostén el teléfono firme y vuelve a intentarlo." };
  return null;
}

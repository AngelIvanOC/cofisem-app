// ============================================================
// Detección del vehículo en el navegador (Fase 2).
// MediaPipe Image Segmenter con DeepLab v3 (Pascal VOC: car, bus,
// motorbike). Licencia Apache 2.0. Corre en el celular del cliente
// sobre una imagen reducida (257×257) de 5 a 10 veces por segundo.
//
// Si el modelo no carga (celular viejo, sin red, sin WebGL/WASM) la
// cámara sigue funcionando como en la Fase 1, sin IA.
// ============================================================

const MODELO =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/deeplab_v3/float32/1/deeplab_v3.tflite";
const WASM = "/mediapipe";

let promesa = null;

/** Carga (una sola vez) el segmentador. Devuelve null si no se puede. */
export function cargarSegmentador() {
  promesa ??= (async () => {
    try {
      const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
      const fileset = await FilesetResolver.forVisionTasks(WASM);
      const crear = (delegate) =>
        ImageSegmenter.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODELO, delegate },
          runningMode: "VIDEO",
          outputCategoryMask: true,
          outputConfidenceMasks: false,
        });
      let seg;
      try {
        seg = await crear("GPU");
      } catch {
        seg = await crear("CPU");
      }
      const labels = seg.getLabels().map((l) => String(l).toLowerCase());
      const clases = new Set(
        ["car", "bus", "motorbike", "motorcycle"].map((c) => labels.indexOf(c)).filter((i) => i >= 0),
      );
      // "Objeto": todo lo que no es fondo ni persona. De frente y de atrás
      // el modelo a veces confunde el vehículo con otra clase (mesa,
      // botella, tv…); para esos ángulos basta con que haya algo sólido
      // dentro de la guía. Las fotos las revisa un empleado.
      const fondo = new Set(["background", "person"].map((c) => labels.indexOf(c)).filter((i) => i >= 0));
      return { seg, clases, fondo };
    } catch (e) {
      console.warn("Detección de vehículo no disponible:", e);
      return null;
    }
  })();
  return promesa;
}

let ultimoTs = 0;

/**
 * Segmenta un cuadro (video o canvas) y devuelve la máscara del vehículo
 * y sus métricas. La máscara es Uint8Array de w×h con 1 = vehículo.
 */
export function segmentarVehiculo(det, fuente) {
  if (!det) return null;
  // VIDEO mode exige timestamps estrictamente crecientes.
  const ts = Math.max(performance.now(), ultimoTs + 1);
  ultimoTs = ts;
  let res = null;
  det.seg.segmentForVideo(fuente, ts, (r) => {
    const m = r.categoryMask;
    if (!m) return;
    const w = m.width;
    const h = m.height;
    const cat = m.getAsUint8Array();
    const mask = new Uint8Array(w * h);
    const objeto = new Uint8Array(w * h);
    let area = 0;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        if (!det.fondo?.has(cat[i])) objeto[i] = 1;
        if (det.clases.has(cat[i])) {
          mask[i] = 1;
          area++;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    res = { mask, objeto, w, h, area: area / (w * h), bbox: area ? { x0, y0, x1, y1 } : null, ...bordes(mask, w, h) };
  });
  return res;
}

// Fracción de pixeles del borde de la imagen ocupados por el vehículo
// (si la máscara "toca" los bordes, el vehículo está cortado).
function bordes(mask, w, h) {
  const lado = (n, f) => {
    let s = 0;
    for (let k = 0; k < n; k++) s += f(k);
    return s / n;
  };
  return {
    toca: {
      arriba: lado(w, (x) => mask[x]),
      abajo: lado(w, (x) => mask[(h - 1) * w + x]),
      izq: lado(h, (y) => mask[y * w]),
      der: lado(h, (y) => mask[y * w + w - 1]),
    },
  };
}

/** ¿El pixel (x, y) está a menos de r de la orilla de la máscara? */
export function cercaDeOrilla(seg, x, y, r) {
  const { mask, w, h } = seg;
  const cx = Math.round(x);
  const cy = Math.round(y);
  if (cx < -r || cy < -r || cx >= w + r || cy >= h + r) return false;
  let hayDentro = false;
  let hayFuera = false;
  for (let dy = -r; dy <= r; dy += 1) {
    const yy = cy + dy;
    for (let dx = -r; dx <= r; dx += 1) {
      if (dx * dx + dy * dy > r * r) continue;
      const xx = cx + dx;
      const v = xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : mask[yy * w + xx];
      if (v) hayDentro = true;
      else hayFuera = true;
      if (hayDentro && hayFuera) return true;
    }
  }
  return false;
}

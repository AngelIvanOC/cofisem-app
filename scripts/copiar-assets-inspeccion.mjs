// Copia a public/ los archivos que la autoinspección carga en el celular
// del cliente, para servirlos desde la propia app (sin CDNs externos):
//   public/mediapipe  → WASM de MediaPipe (detección del vehículo)
//   public/tesseract  → worker, core WASM y datos en inglés (OCR de VIN/odómetro)
import { copyFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const nm = join(process.cwd(), "node_modules");
const pub = join(process.cwd(), "public");

function copiar(origenDir, destinoDir, archivos) {
  mkdirSync(destinoDir, { recursive: true });
  for (const f of archivos) {
    const o = join(origenDir, f);
    if (!existsSync(o)) throw new Error(`No se encontró ${o}`);
    copyFileSync(o, join(destinoDir, f));
  }
}

// tesseract.js-core no siempre queda en la raíz de node_modules (pnpm).
function rutaCoreTesseract() {
  const directo = join(nm, "tesseract.js-core");
  if (existsSync(directo)) return directo;
  const pnpm = join(nm, ".pnpm");
  const d = readdirSync(pnpm).find((x) => x.startsWith("tesseract.js-core@"));
  if (!d) throw new Error("No se encontró tesseract.js-core");
  return join(pnpm, d, "node_modules", "tesseract.js-core");
}

copiar(join(nm, "@mediapipe", "tasks-vision", "wasm"), join(pub, "mediapipe"), [
  "vision_wasm_internal.js",
  "vision_wasm_internal.wasm",
]);
copiar(join(nm, "tesseract.js", "dist"), join(pub, "tesseract"), ["worker.min.js"]);
copiar(rutaCoreTesseract(), join(pub, "tesseract", "core"), [
  "tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js",
  "tesseract-core-relaxedsimd-lstm.wasm.js",
]);
copiar(join(nm, "@tesseract.js-data", "eng", "4.0.0"), join(pub, "tesseract", "lang"), ["eng.traineddata.gz"]);
console.log("Archivos de la autoinspección copiados a public/");

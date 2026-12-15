// Copia los archivos WASM de MediaPipe (detección del vehículo en la
// autoinspección) a public/mediapipe para servirlos desde la propia app.
import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const origen = join(process.cwd(), "node_modules", "@mediapipe", "tasks-vision", "wasm");
const destino = join(process.cwd(), "public", "mediapipe");
mkdirSync(destino, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) {
  if (!existsSync(join(origen, f))) throw new Error(`No se encontró ${f} en ${origen}`);
  copyFileSync(join(origen, f), join(destino, f));
}
console.log("MediaPipe WASM copiado a public/mediapipe");

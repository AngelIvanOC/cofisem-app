// ============================================================
// Coincidencia silueta ↔ vehículo (Fase 2).
// Cada tramo de la silueta tiene puntos de muestra; un tramo se pinta
// de azul cuando la mayoría de sus puntos quedan a pocos pixeles de la
// orilla de la máscara del vehículo.
// ============================================================
import { siluetaDe } from "../siluetas";
import { cercaDeOrilla } from "./segmentador";

export const VB_W = 400;
export const VB_H = 225;

// Ángulos donde se exige la coincidencia de tramos.
export const ANGULOS_CON_SILUETA = new Set([
  "frontal",
  "trasera",
  "lateral_izq",
  "lateral_der",
  "tres_cuartos_del_izq",
  "tres_cuartos_tras_der",
]);

// Ángulos de cristales: solo se pide que haya un vehículo en cuadro.
export const ANGULOS_CON_VEHICULO = new Set([...ANGULOS_CON_SILUETA, "parabrisas", "medallon"]);

const cache = new Map();

/** Puntos de muestra (en coordenadas del viewBox) de los tramos evaluables. */
export function puntosDeSilueta(tipo, angulo, paso = 9) {
  const k = `${tipo}:${angulo}`;
  if (cache.has(k)) return cache.get(k);
  const { tramos, espejo } = siluetaDe(tipo, angulo);
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${VB_W} ${VB_H}`);
  svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;visibility:hidden";
  document.body.appendChild(svg);
  const out = [];
  try {
    for (const t of tramos) {
      if (t.interno || t.sutil) continue;
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", t.d);
      svg.appendChild(p);
      const L = p.getTotalLength();
      const n = Math.max(4, Math.round(L / paso));
      const puntos = [];
      for (let i = 0; i <= n; i++) {
        const q = p.getPointAtLength((L * i) / n);
        puntos.push([espejo ? VB_W - q.x : q.x, q.y]);
      }
      out.push({ id: t.id, puntos });
    }
  } finally {
    svg.remove();
  }
  cache.set(k, out);
  return out;
}

/**
 * Transformación de coordenadas del viewBox de la silueta (dibujada
 * con preserveAspectRatio "meet" dentro de `cajaSvg`) a la máscara,
 * que cubre el video mostrado con object-fit "cover" en `cajaVideo`.
 */
export function crearMapeo(cajaSvg, cajaVideo, video, seg) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const s = Math.min(cajaSvg.width / VB_W, cajaSvg.height / VB_H);
  const sx0 = cajaSvg.left + (cajaSvg.width - VB_W * s) / 2;
  const sy0 = cajaSvg.top + (cajaSvg.height - VB_H * s) / 2;
  const sv = Math.max(cajaVideo.width / vw, cajaVideo.height / vh);
  const vx0 = cajaVideo.left + (cajaVideo.width - vw * sv) / 2;
  const vy0 = cajaVideo.top + (cajaVideo.height - vh * sv) / 2;
  const mx = seg.w / vw;
  const my = seg.h / vh;
  return ([x, y]) => {
    const px = sx0 + x * s;
    const py = sy0 + y * s;
    return [((px - vx0) / sv) * mx, ((py - vy0) / sv) * my];
  };
}

/** Devuelve { ok: Set<id>, fraccion } según los tramos que coinciden. */
export function evaluarTramos(seg, tramos, mapeo, { radio, minPuntos = 0.6 } = {}) {
  const ok = new Set();
  if (!seg || !mapeo || !tramos.length) return { ok, fraccion: 0 };
  const r = radio ?? Math.max(3, Math.round(seg.w * 0.03));
  for (const t of tramos) {
    let cerca = 0;
    for (const p of t.puntos) {
      const [x, y] = mapeo(p);
      if (cercaDeOrilla(seg, x, y, r)) cerca++;
    }
    if (cerca / t.puntos.length >= minPuntos) ok.add(t.id);
  }
  return { ok, fraccion: ok.size / tramos.length };
}

/**
 * Validaciones del vehículo sobre la foto tomada. Devuelve el problema
 * principal o null.
 */
export function evaluarVehiculo(seg, angulo, tipo, aspectoFuente = 16 / 9) {
  if (!seg || !ANGULOS_CON_VEHICULO.has(angulo)) return null;
  if (!seg.bbox || seg.area < 0.06) {
    return { codigo: "sin_vehiculo", mensaje: "No se detectó un vehículo. Asegúrate de que se vea completo en la foto." };
  }
  if (!ANGULOS_CON_SILUETA.has(angulo)) return null;

  const t = seg.toca;
  const cortado = t.izq > 0.18 || t.der > 0.18 || t.arriba > 0.25 || t.abajo > 0.6;
  if (cortado) {
    return { codigo: "cortado", mensaje: "Parte del vehículo está cortada. Aléjate un poco para que quepa completo." };
  }

  const { x0, y0, x1, y1 } = seg.bbox;
  // La máscara es cuadrada aunque la foto no: se corrige con el aspecto real.
  const proporcion = (((x1 - x0 + 1) / seg.w) / ((y1 - y0 + 1) / seg.h)) * aspectoFuente;
  const moto = tipo === "moto";
  if ((angulo === "lateral_izq" || angulo === "lateral_der") && proporcion < (moto ? 1.0 : 1.5)) {
    return { codigo: "angulo", mensaje: "No se ve el costado completo. Párate de lado al vehículo, a la altura de las puertas." };
  }
  if ((angulo === "frontal" || angulo === "trasera") && proporcion > (moto ? 1.3 : 2.6)) {
    return {
      codigo: "angulo",
      mensaje: angulo === "frontal" ? "No se visualiza la parte delantera. Párate de frente al vehículo." : "No se visualiza la parte trasera. Párate detrás del vehículo.",
    };
  }
  return null;
}

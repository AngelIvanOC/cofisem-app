// ============================================================
// Coincidencia silueta ↔ vehículo (Fase 2).
// Cada tramo de la silueta tiene puntos de muestra; un tramo se pinta
// de azul cuando la mayoría de sus puntos quedan a pocos pixeles de la
// orilla de la máscara del vehículo.
// ============================================================
import { siluetaDe, TRAMOS_POR_TRAZO } from "../siluetas";
import { cercaDeOrilla } from "./segmentador";

export const VB_W = 400;
export const VB_H = 225;

// Ángulos donde se exige la coincidencia con la silueta.
export const ANGULOS_CON_SILUETA = new Set([
  "frontal",
  "trasera",
  "lateral_izq_del",
  "lateral_izq_tras",
  "lateral_der_del",
  "lateral_der_tras",
  "lateral_izq",
  "lateral_der",
  "tres_cuartos_del_izq",
  "tres_cuartos_tras_der",
]);

// Ángulos de cristales (anteriores): solo se pide que haya un vehículo en cuadro.
export const ANGULOS_CON_VEHICULO = new Set([...ANGULOS_CON_SILUETA, "parabrisas", "medallon"]);

// Medios laterales: el vehículo sale del cuadro por el lado abierto.
const LADO_ABIERTO = {
  lateral_izq_del: "der",
  lateral_izq_tras: "izq",
  lateral_der_del: "izq",
  lateral_der_tras: "der",
};

const cache = new Map();

/**
 * Parte el trazo único de la silueta en TRAMOS_POR_TRAZO tramos de
 * igual longitud y devuelve sus puntos de muestra (coordenadas del viewBox).
 */
export function puntosDeSilueta(tipo, angulo, paso = 8) {
  const k = `${tipo}:${angulo}`;
  if (cache.has(k)) return cache.get(k);
  const { d, espejo, sinTramos } = siluetaDe(tipo, angulo);
  const out = [];
  if (sinTramos) {
    cache.set(k, out);
    return out;
  }
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${VB_W} ${VB_H}`);
  svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;visibility:hidden";
  document.body.appendChild(svg);
  try {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
    const L = p.getTotalLength();
    const n = TRAMOS_POR_TRAZO;
    const m = Math.max(4, Math.round(L / n / paso));
    for (let t = 0; t < n; t++) {
      const puntos = [];
      for (let i = 0; i <= m; i++) {
        const q = p.getPointAtLength((L * (t + i / m)) / n);
        puntos.push([espejo ? VB_W - q.x : q.x, q.y]);
      }
      out.push({ id: t, puntos });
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
export function evaluarTramos(seg, tramos, mapeo, { radio, minPuntos = 0.5 } = {}) {
  const ok = new Set();
  if (!seg || !mapeo || !tramos.length) return { ok, fraccion: 0 };
  // Tolerancia amplia (~5 % del ancho): cada modelo es distinto y la
  // silueta es solo una guía genérica.
  const r = radio ?? Math.max(4, Math.round(seg.w * 0.05));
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
  const abierto = LADO_ABIERTO[angulo];
  const cortado = (abierto !== "izq" && t.izq > 0.18) || (abierto !== "der" && t.der > 0.18) || t.arriba > 0.25 || t.abajo > 0.6;
  if (cortado) {
    return { codigo: "cortado", mensaje: "Parte del vehículo está cortada. Aléjate un poco para que quepa completo." };
  }

  // En los medios laterales el vehículo sale del cuadro: no se mide la proporción.
  if (abierto) return null;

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

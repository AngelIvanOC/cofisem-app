// ============================================================
// Siluetas de la cámara guiada (viewBox 400×225, cámara en horizontal).
// Cada foto lleva UN SOLO TRAZO genérico: solo el contorno exterior,
// sin faros, ventanas, parrillas ni llantas por dentro. Así encaja en
// cualquier modelo (sedán, hatchback, SUV, pick-up).
//
// Laterales: la foto toma MEDIO vehículo (mitad delantera o trasera),
// con la línea del techo y la de abajo abiertas hacia el centro del
// vehículo para que las dos fotos de un lado se empalmen.
//
// Para la detección (Fase 2) el trazo se parte en TRAMOS iguales de
// longitud (ver deteccion/tramos.js); cada tramo se pinta de azul
// cuando coincide con la orilla del vehículo.
// ============================================================

const W = 400;
export const TRAMOS_POR_TRAZO = 10;

// ── Auto y camioneta ────────────────────────────────────────
// Frente: trapecio redondeado (techo angosto, carrocería ancha).
const FRENTE =
  "M150 30 L250 30 Q258 30 263 37 L310 110 Q315 118 315 128 L315 170 Q314 192 296 197 Q200 210 104 197 Q86 192 85 170 L85 128 Q85 118 90 110 L137 37 Q142 30 150 30 Z";

// Atrás: igual pero con los hombros más redondos.
const ATRAS =
  "M142 32 Q200 26 258 32 Q280 36 292 58 L310 98 Q316 110 316 128 L315 170 Q313 192 296 197 Q200 210 104 197 Q87 192 85 170 L84 128 Q84 110 90 98 L108 58 Q120 36 142 32 Z";

// Medio perfil con el frente a la izquierda (lado izquierdo, mitad
// delantera). Techo y piso abiertos hacia la derecha.
const MITAD_DELANTERA =
  "M396 40 L262 42 Q248 43 238 51 L188 92 Q180 99 168 100 L86 107 Q62 110 50 126 Q44 136 44 152 L44 172 Q46 182 58 183 L94 184 A32 32 0 0 0 158 184 L396 184";

// Medio perfil con la parte trasera a la derecha (lado izquierdo,
// mitad trasera). Techo y piso abiertos hacia la izquierda.
const MITAD_TRASERA =
  "M4 40 L160 39 Q206 40 244 58 L300 88 Q330 102 346 124 Q354 136 354 152 L354 172 Q352 182 340 183 L306 184 A32 32 0 0 1 242 184 L4 184";

// Perfil completo (solo para inspecciones creadas con los ángulos anteriores).
const PERFIL =
  "M30 160 Q24 140 32 126 L62 114 L136 104 L176 76 L262 74 L306 102 L350 110 Q362 116 362 136 L360 158 Q358 164 346 164 L316 164 A26 26 0 0 0 264 164 L138 164 A26 26 0 0 0 86 164 L42 164 Q32 164 30 160 Z";

// Cristal (parabrisas / medallón, ángulos anteriores).
const CRISTAL = "M124 46 L276 46 Q284 46 288 54 L330 168 Q332 176 322 178 Q200 192 78 178 Q68 176 70 168 L112 54 Q116 46 124 46 Z";

// ── Moto ────────────────────────────────────────────────────
// Perfil con el frente a la izquierda: llanta delantera, horquilla,
// manubrio, tanque, asiento y llanta trasera en un solo trazo abierto.
const MOTO_PERFIL =
  "M100 212 A44 44 0 0 1 56 168 A44 44 0 0 1 112 126 L132 62 L160 58 L174 84 Q214 72 250 88 L300 94 Q326 100 330 136 A44 44 0 0 1 344 168 A44 44 0 0 1 300 212";

// Frente / atrás: angosta abajo (llanta) y ancha arriba (manubrio).
const MOTO_FRENTE =
  "M186 206 L182 142 Q162 132 152 100 L122 84 Q112 64 132 58 L268 58 Q288 64 278 84 L248 100 Q238 132 218 142 L214 206 Z";

// ── Acercamientos: solo esquinas de encuadre (no llevan IA) ─
const esquinas = (x1, y1, x2, y2, l = 26) =>
  `M${x1} ${y1 + l} L${x1} ${y1} L${x1 + l} ${y1} M${x2 - l} ${y1} L${x2} ${y1} L${x2} ${y1 + l} ` +
  `M${x2} ${y2 - l} L${x2} ${y2} L${x2 - l} ${y2} M${x1 + l} ${y2} L${x1} ${y2} L${x1} ${y2 - l}`;

const VIN = { d: esquinas(60, 80, 340, 145), sinTramos: true };
const ODOMETRO = { d: esquinas(80, 40, 320, 185), sinTramos: true };

const espejo = (d) => ({ d, espejo: true });

const DE_AUTO = {
  frontal: FRENTE,
  trasera: ATRAS,
  lateral_izq_del: MITAD_DELANTERA,
  lateral_izq_tras: MITAD_TRASERA,
  lateral_der_del: espejo(MITAD_DELANTERA),
  lateral_der_tras: espejo(MITAD_TRASERA),
  // Ángulos anteriores (inspecciones ya creadas).
  lateral_izq: PERFIL,
  lateral_der: espejo(PERFIL),
  tres_cuartos_del_izq: PERFIL,
  tres_cuartos_tras_der: espejo(PERFIL),
  parabrisas: CRISTAL,
  medallon: CRISTAL,
  vin: VIN,
  odometro: ODOMETRO,
};

const SILUETAS = {
  auto: DE_AUTO,
  camioneta: DE_AUTO,
  moto: {
    frontal: MOTO_FRENTE,
    trasera: MOTO_FRENTE,
    lateral_izq: MOTO_PERFIL,
    lateral_der: espejo(MOTO_PERFIL),
    vin: VIN,
    odometro: ODOMETRO,
  },
};

/** { d, espejo, sinTramos } del ángulo. */
export function siluetaDe(tipo, angulo) {
  const s = SILUETAS[tipo]?.[angulo] ?? SILUETAS.auto[angulo] ?? VIN;
  return typeof s === "string" ? { d: s, espejo: false, sinTramos: false } : { espejo: false, sinTramos: false, ...s };
}

const transformar = (espejo) => (espejo ? `translate(${W} 0) scale(-1 1)` : undefined);

/**
 * @param {Set<number>} [tramosOk] índices de tramos que ya coinciden (Fase 2)
 */
export default function Silueta({ tipo, angulo, tramosOk, className = "", grosor = 2.4 }) {
  const { d, espejo } = siluetaDe(tipo, angulo);
  const n = TRAMOS_POR_TRAZO;
  const todos = tramosOk && tramosOk.size >= n;
  return (
    <svg viewBox={`0 0 ${W} 225`} className={className} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <g transform={transformar(espejo)} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {/* Borde oscuro para que se vea sobre cualquier fondo */}
        <path d={d} stroke="#000" strokeOpacity="0.45" strokeWidth={grosor + 2.4} />
        <path d={d} stroke={todos ? "#3b82f6" : "#ffffff"} strokeWidth={grosor} strokeDasharray={todos ? undefined : "8 6"} />
        {/* Tramos que ya coinciden, en azul sobre el mismo trazo */}
        {!todos &&
          [...(tramosOk ?? [])].map((i) => (
            <path key={i} d={d} pathLength={n} stroke="#3b82f6" strokeWidth={grosor * 1.3} strokeDasharray={`1 ${n}`} strokeDashoffset={-i} strokeLinecap="butt" />
          ))}
      </g>
    </svg>
  );
}

/** Miniatura en color de marca (instrucciones antes de abrir la cámara). */
export function SiluetaMini({ tipo, angulo, className = "", color = "#13193a" }) {
  const { d, espejo } = siluetaDe(tipo, angulo);
  return (
    <svg viewBox={`0 0 ${W} 225`} className={className} aria-hidden="true">
      <path d={d} transform={transformar(espejo)} fill="none" stroke={color} strokeWidth="5" strokeDasharray="12 8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ============================================================
// Siluetas propias de Cofisem para la cámara guiada.
// viewBox 400×225 (16:9, cámara en horizontal). Cada silueta está
// dividida en TRAMOS (cofre, techo, defensas, arcos…) para que en la
// Fase 2 cada tramo se pinte de azul cuando coincida con la orilla
// del vehículo detectada por el modelo de segmentación.
// ============================================================

const W = 400;

// ── Auto ────────────────────────────────────────────────────
const AUTO_LATERAL = [
  { id: "defensa_del", d: "M50 150 Q40 140 44 126 L62 118" },
  { id: "cofre", d: "M62 118 L132 108" },
  { id: "parabrisas", d: "M132 108 L172 79" },
  { id: "techo", d: "M172 79 L262 77" },
  { id: "medallon", d: "M262 77 L302 104" },
  { id: "cajuela", d: "M302 104 L344 110 Q356 114 355 130" },
  { id: "defensa_tras", d: "M355 130 L352 152 Q350 160 338 160 L318 160" },
  { id: "arco_del", d: "M82 160 A28 28 0 0 1 138 160" },
  { id: "arco_tras", d: "M262 160 A28 28 0 0 1 318 160" },
  { id: "estribo", d: "M138 160 L262 160 M50 150 Q52 160 62 160 L82 160" },
  { id: "llanta_del", d: "M88 162 A22 22 0 1 0 132 162 A22 22 0 1 0 88 162", interno: true },
  { id: "llanta_tras", d: "M268 162 A22 22 0 1 0 312 162 A22 22 0 1 0 268 162", interno: true },
];

const AUTO_FRONTAL = [
  { id: "techo", d: "M135 62 L265 62" },
  { id: "pilar_izq", d: "M135 62 L108 106" },
  { id: "pilar_der", d: "M265 62 L292 106" },
  { id: "cofre", d: "M100 110 L300 110" },
  { id: "costado_izq", d: "M100 110 Q86 116 84 150" },
  { id: "costado_der", d: "M300 110 Q314 116 316 150" },
  { id: "defensa", d: "M84 150 Q84 166 100 166 L300 166 Q316 166 316 150" },
  { id: "faro_izq", d: "M100 122 L150 126 L146 140 L98 136 Z", interno: true },
  { id: "faro_der", d: "M300 122 L250 126 L254 140 L302 136 Z", interno: true },
  { id: "parrilla", d: "M162 132 L238 132 L232 150 L168 150 Z", interno: true },
  { id: "llanta_izq", d: "M92 166 L92 186 L122 186 L122 166" },
  { id: "llanta_der", d: "M278 166 L278 186 L308 186 L308 166" },
  { id: "espejos", d: "M104 100 L84 96 L86 108 L100 108 M296 100 L316 96 L314 108 L300 108" },
];

const AUTO_TRASERA = [
  { id: "techo", d: "M140 64 L260 64" },
  { interno: true, id: "medallon", d: "M140 64 L116 102 L284 102 L260 64" },
  { id: "cajuela", d: "M108 108 L292 108" },
  { id: "costado_izq", d: "M108 108 Q88 114 86 150" },
  { id: "costado_der", d: "M292 108 Q312 114 314 150" },
  { id: "defensa", d: "M86 150 Q86 168 102 168 L298 168 Q314 168 314 150" },
  { id: "calavera_izq", d: "M92 118 L138 120 L136 136 L90 134 Z", interno: true },
  { id: "calavera_der", d: "M308 118 L262 120 L264 136 L310 134 Z", interno: true },
  { id: "placa", d: "M172 136 L228 136 L228 154 L172 154 Z", interno: true },
  { id: "llanta_izq", d: "M94 168 L94 186 L124 186 L124 168" },
  { id: "llanta_der", d: "M276 168 L276 186 L306 186 L306 168" },
];

const AUTO_TRES_CUARTOS = [
  { id: "frente", d: "M48 124 L52 156 L108 168" },
  { id: "faro", d: "M54 122 L96 130 L100 142 L56 136 Z", interno: true },
  { id: "cofre", d: "M48 120 L104 116 L170 104" },
  { id: "parabrisas", d: "M104 116 L140 80 L184 78 L170 104" },
  { id: "techo", d: "M184 78 L280 80" },
  { id: "medallon", d: "M280 80 L318 106" },
  { id: "cajuela", d: "M318 106 L352 112 L354 140" },
  { id: "defensa_tras", d: "M354 140 L350 158 L334 160" },
  { id: "arco_del", d: "M108 168 L120 168 A26 26 0 0 1 172 166" },
  { id: "estribo", d: "M172 166 L270 162" },
  { id: "arco_tras", d: "M270 162 A26 26 0 0 1 320 160 L334 160" },
  { id: "llanta_del", d: "M126 170 A20 20 0 1 0 166 170 A20 20 0 1 0 126 170", interno: true },
  { id: "llanta_tras", d: "M276 164 A20 20 0 1 0 316 164 A20 20 0 1 0 276 164", interno: true },
];

// ── Camioneta (SUV / pick-up): más alta y de techo largo ───
const CAMIONETA_LATERAL = [
  { id: "defensa_del", d: "M44 150 Q36 138 40 118 L58 108" },
  { id: "cofre", d: "M58 108 L124 100" },
  { id: "parabrisas", d: "M124 100 L160 62" },
  { id: "techo", d: "M160 62 L330 60" },
  { id: "medallon", d: "M330 60 L346 98" },
  { id: "cajuela", d: "M346 98 L358 104 L358 132" },
  { id: "defensa_tras", d: "M358 132 L356 154 Q354 162 342 162 L322 162" },
  { id: "arco_del", d: "M78 162 A31 31 0 0 1 140 162" },
  { id: "arco_tras", d: "M260 162 A31 31 0 0 1 322 162" },
  { id: "estribo", d: "M140 162 L260 162 M44 150 Q46 162 58 162 L78 162" },
  { id: "llanta_del", d: "M84 164 A25 25 0 1 0 134 164 A25 25 0 1 0 84 164", interno: true },
  { id: "llanta_tras", d: "M266 164 A25 25 0 1 0 316 164 A25 25 0 1 0 266 164", interno: true },
];

const CAMIONETA_FRONTAL = [
  { id: "techo", d: "M128 46 L272 46" },
  { id: "pilar_izq", d: "M128 46 L104 96" },
  { id: "pilar_der", d: "M272 46 L296 96" },
  { id: "cofre", d: "M94 100 L306 100" },
  { id: "costado_izq", d: "M94 100 Q78 106 76 150" },
  { id: "costado_der", d: "M306 100 Q322 106 324 150" },
  { id: "defensa", d: "M76 150 Q76 170 94 170 L306 170 Q324 170 324 150" },
  { id: "faro_izq", d: "M92 112 L146 116 L142 132 L90 128 Z", interno: true },
  { id: "faro_der", d: "M308 112 L254 116 L258 132 L310 128 Z", interno: true },
  { id: "parrilla", d: "M154 116 L246 116 L240 148 L160 148 Z", interno: true },
  { id: "llanta_izq", d: "M84 170 L84 192 L118 192 L118 170" },
  { id: "llanta_der", d: "M282 170 L282 192 L316 192 L316 170" },
  { id: "espejos", d: "M98 88 L74 84 L76 98 L94 98 M302 88 L326 84 L324 98 L306 98" },
];

const CAMIONETA_TRASERA = [
  { id: "techo", d: "M132 48 L268 48" },
  { interno: true, id: "medallon", d: "M132 48 L112 94 L288 94 L268 48" },
  { id: "cajuela", d: "M100 100 L300 100" },
  { id: "costado_izq", d: "M100 100 Q80 106 78 150" },
  { id: "costado_der", d: "M300 100 Q320 106 322 150" },
  { id: "defensa", d: "M78 150 Q78 170 96 170 L304 170 Q322 170 322 150" },
  { id: "calavera_izq", d: "M84 106 L120 108 L118 138 L82 136 Z", interno: true },
  { id: "calavera_der", d: "M316 106 L280 108 L282 138 L318 136 Z", interno: true },
  { id: "placa", d: "M170 132 L230 132 L230 152 L170 152 Z", interno: true },
  { id: "llanta_izq", d: "M86 170 L86 192 L120 192 L120 170" },
  { id: "llanta_der", d: "M280 170 L280 192 L314 192 L314 170" },
];

// ── Cristales y acercamientos (todos los tipos de 4 ruedas) ─
const PARABRISAS = [
  { id: "marco_sup", d: "M118 48 L282 48" },
  { id: "marco_izq", d: "M118 48 L68 172" },
  { id: "marco_der", d: "M282 48 L332 172" },
  { id: "marco_inf", d: "M68 172 Q200 186 332 172" },
];

const MEDALLON = [
  { id: "marco_sup", d: "M130 58 L270 58" },
  { id: "marco_izq", d: "M130 58 L90 162" },
  { id: "marco_der", d: "M270 58 L310 162" },
  { id: "marco_inf", d: "M90 162 Q200 172 310 162" },
];

const esquinas = (x1, y1, x2, y2, l = 26) => [
  { id: "esq_si", d: `M${x1} ${y1 + l} L${x1} ${y1} L${x1 + l} ${y1}` },
  { id: "esq_sd", d: `M${x2 - l} ${y1} L${x2} ${y1} L${x2} ${y1 + l}` },
  { id: "esq_id", d: `M${x2} ${y2 - l} L${x2} ${y2} L${x2 - l} ${y2}` },
  { id: "esq_ii", d: `M${x1 + l} ${y2} L${x1} ${y2} L${x1} ${y2 - l}` },
];

const VIN = [...esquinas(60, 80, 340, 145), { id: "guia", d: "M80 112.5 L320 112.5", sutil: true }];

const ODOMETRO = [
  ...esquinas(80, 40, 320, 185),
  { id: "tablero", d: "M200 70 A55 55 0 1 1 199.9 70", sutil: true },
];

// ── Moto ────────────────────────────────────────────────────
const MOTO_LATERAL = [
  { id: "llanta_del", d: "M60 158 A42 42 0 1 0 144 158 A42 42 0 1 0 60 158" },
  { id: "llanta_tras", d: "M256 158 A42 42 0 1 0 340 158 A42 42 0 1 0 256 158" },
  { id: "horquilla", d: "M102 158 L136 82" },
  { id: "manubrio", d: "M126 72 L146 66 L154 80" },
  { id: "tanque", d: "M146 92 Q170 76 214 84 L222 100" },
  { id: "asiento", d: "M214 92 L272 90 Q284 92 288 102" },
  { id: "chasis", d: "M146 96 L176 140 L242 140 L298 158" },
  { id: "salpicadera", d: "M288 102 L314 108" },
];

const MOTO_FRONTAL = [
  { id: "llanta", d: "M186 140 L186 200 L214 200 L214 140" },
  { id: "salpicadera", d: "M178 132 Q200 120 222 132" },
  { id: "horquilla", d: "M180 128 L172 84 M220 128 L228 84" },
  { id: "faro", d: "M200 76 A20 20 0 1 0 200.1 76", interno: true },
  { id: "manubrio", d: "M112 62 L168 72 M288 62 L232 72" },
  { id: "espejos", d: "M128 60 L118 34 M272 60 L282 34" },
  { id: "parabrisas", d: "M176 70 L184 30 L216 30 L224 70" },
];

const MOTO_TRASERA = [
  { id: "llanta", d: "M184 140 L184 202 L216 202 L216 140" },
  { id: "salpicadera", d: "M176 132 Q200 118 224 132" },
  { id: "calavera", d: "M182 98 L218 98 L214 112 L186 112 Z", interno: true },
  { id: "placa", d: "M180 116 L220 116 L220 134 L180 134 Z", interno: true },
  { id: "asiento", d: "M170 92 Q200 70 230 92" },
  { id: "manubrio", d: "M116 56 L170 74 M284 56 L230 74" },
  { id: "espejos", d: "M130 54 L120 30 M270 54 L280 30" },
];

const SILUETAS = {
  auto: {
    frontal: AUTO_FRONTAL,
    trasera: AUTO_TRASERA,
    lateral_izq: AUTO_LATERAL,
    lateral_der: { tramos: AUTO_LATERAL, espejo: true },
    tres_cuartos_del_izq: AUTO_TRES_CUARTOS,
    tres_cuartos_tras_der: { tramos: AUTO_TRES_CUARTOS, espejo: true },
    parabrisas: PARABRISAS,
    medallon: MEDALLON,
    vin: VIN,
    odometro: ODOMETRO,
  },
  camioneta: {
    frontal: CAMIONETA_FRONTAL,
    trasera: CAMIONETA_TRASERA,
    lateral_izq: CAMIONETA_LATERAL,
    lateral_der: { tramos: CAMIONETA_LATERAL, espejo: true },
    tres_cuartos_del_izq: AUTO_TRES_CUARTOS,
    tres_cuartos_tras_der: { tramos: AUTO_TRES_CUARTOS, espejo: true },
    parabrisas: PARABRISAS,
    medallon: MEDALLON,
    vin: VIN,
    odometro: ODOMETRO,
  },
  moto: {
    frontal: MOTO_FRONTAL,
    trasera: MOTO_TRASERA,
    lateral_izq: { tramos: MOTO_LATERAL, espejo: true },
    lateral_der: MOTO_LATERAL,
    vin: VIN,
    odometro: ODOMETRO,
  },
};

export function siluetaDe(tipo, angulo) {
  const s = SILUETAS[tipo]?.[angulo] ?? SILUETAS.auto[angulo] ?? VIN;
  return Array.isArray(s) ? { tramos: s, espejo: false } : s;
}

/**
 * @param {Set<string>} [tramosOk] tramos que ya coinciden (Fase 2)
 */
export default function Silueta({ tipo, angulo, tramosOk, className = "", grosor = 2.2 }) {
  const { tramos, espejo } = siluetaDe(tipo, angulo);
  return (
    <svg viewBox={`0 0 ${W} 225`} className={className} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <g transform={espejo ? `translate(${W} 0) scale(-1 1)` : undefined} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {tramos.map((t) => {
          const ok = tramosOk?.has(t.id);
          return (
            <path
              key={t.id}
              d={t.d}
              stroke={ok ? "#3b82f6" : "#ffffff"}
              strokeOpacity={t.sutil ? 0.45 : 0.95}
              strokeWidth={ok ? grosor * 1.4 : grosor}
              strokeDasharray={ok ? undefined : "7 6"}
              style={{ filter: "drop-shadow(0 0 2px rgba(0,0,0,.6))", transition: "stroke .2s" }}
            />
          );
        })}
      </g>
    </svg>
  );
}

/** Miniatura en color de marca (para mapa del vehículo e instrucciones). */
export function SiluetaMini({ tipo, angulo, className = "", color = "#13193a" }) {
  const { tramos, espejo } = siluetaDe(tipo, angulo);
  return (
    <svg viewBox={`0 0 ${W} 225`} className={className} aria-hidden="true">
      <g transform={espejo ? `translate(${W} 0) scale(-1 1)` : undefined} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
        {tramos.map((t) => (
          <path key={t.id} d={t.d} strokeOpacity={t.sutil ? 0.35 : 1} />
        ))}
      </g>
    </svg>
  );
}

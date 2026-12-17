// ============================================================
// Ángulos de la autoinspección por tipo de vehículo.
// Mantener en sync con supabase/functions/autoinspeccion/index.ts
// ============================================================

// Esquema de 6 fotos exteriores (como Quálitas): frente, atrás y dos por
// lado (mitad delantera y mitad trasera). Cada foto toma medio vehículo,
// así se ve grande sin tener que alejarse.
const MITAD_ASI_SI = "La silueta marca la mitad del vehículo. Lo que sobra hacia el centro puede salir del cuadro.";

export const ANGULOS_INFO = {
  frontal: {
    label: "Frontal",
    instruccion: "Párate frente al vehículo a unos 2 o 3 metros. Que el frente completo quede dentro de la silueta.",
    orientacion: "horizontal",
  },
  trasera: {
    label: "Trasera",
    instruccion: "Párate detrás del vehículo a unos 2 o 3 metros. Que la parte trasera completa quede dentro de la silueta.",
    orientacion: "horizontal",
  },
  lateral_izq_del: {
    label: "Izquierdo delantero",
    instruccion: "Del lado del conductor, párate frente a la puerta delantera. Que se vea de la defensa delantera hasta la mitad del vehículo.",
    orientacion: "horizontal",
    asiSi: MITAD_ASI_SI,
  },
  lateral_izq_tras: {
    label: "Izquierdo trasero",
    instruccion: "Del lado del conductor, párate frente a la puerta trasera. Que se vea de la mitad del vehículo hasta la defensa trasera.",
    orientacion: "horizontal",
    asiSi: MITAD_ASI_SI,
  },
  lateral_der_del: {
    label: "Derecho delantero",
    instruccion: "Del lado del copiloto, párate frente a la puerta delantera. Que se vea de la defensa delantera hasta la mitad del vehículo.",
    orientacion: "horizontal",
    asiSi: MITAD_ASI_SI,
  },
  lateral_der_tras: {
    label: "Derecho trasero",
    instruccion: "Del lado del copiloto, párate frente a la puerta trasera. Que se vea de la mitad del vehículo hasta la defensa trasera.",
    orientacion: "horizontal",
    asiSi: MITAD_ASI_SI,
  },
  lateral_izq: {
    label: "Lateral izquierdo",
    instruccion: "Del lado del conductor, aléjate lo suficiente para que quepa el vehículo completo de defensa a defensa.",
    orientacion: "horizontal",
  },
  lateral_der: {
    label: "Lateral derecho",
    instruccion: "Del lado del copiloto, aléjate lo suficiente para que quepa el vehículo completo de defensa a defensa.",
    orientacion: "horizontal",
  },
  // Ángulos anteriores (dic 2026): ya no se piden, se conservan para
  // mostrar las fotos de inspecciones creadas antes del cambio.
  tres_cuartos_del_izq: {
    label: "3/4 delantero izquierdo",
    instruccion: "Párate en la esquina delantera del lado del conductor, de modo que se vea el frente y el costado.",
    orientacion: "horizontal",
  },
  tres_cuartos_tras_der: {
    label: "3/4 trasero derecho",
    instruccion: "Párate en la esquina trasera del lado del copiloto, de modo que se vea la parte trasera y el costado.",
    orientacion: "horizontal",
  },
  parabrisas: {
    label: "Parabrisas",
    instruccion: "Toma el parabrisas completo desde el frente, un poco elevado. Que se aprecie si tiene estrellados.",
    orientacion: "horizontal",
  },
  medallon: {
    label: "Medallón",
    instruccion: "Toma el cristal trasero (medallón) completo desde atrás.",
    orientacion: "horizontal",
  },
  vin: {
    label: "Número de serie (VIN)",
    instruccion: "Acércate a la placa del número de serie (tablero, puerta del conductor o chasis) hasta que se lea claramente.",
    orientacion: "libre",
  },
  odometro: {
    label: "Odómetro",
    instruccion: "Enciende el vehículo y toma el tablero de modo que se lea el kilometraje.",
    orientacion: "libre",
  },
};

const DE_CUATRO_RUEDAS = [
  "frontal",
  "lateral_izq_del",
  "lateral_izq_tras",
  "trasera",
  "lateral_der_tras",
  "lateral_der_del",
  "vin",
  "odometro",
];

export const ANGULOS_POR_TIPO = {
  auto: DE_CUATRO_RUEDAS,
  camioneta: DE_CUATRO_RUEDAS,
  moto: ["frontal", "trasera", "lateral_izq", "lateral_der", "vin", "odometro"],
};

export const TIPOS_VEHICULO = [
  { value: "auto", label: "Auto" },
  { value: "camioneta", label: "Camioneta" },
  { value: "moto", label: "Moto" },
];

export const angulosDe = (tipo) => ANGULOS_POR_TIPO[tipo] ?? ANGULOS_POR_TIPO.auto;
/**
 * Ángulos a mostrar en galería e informe. Si la inspección se creó con los
 * ángulos anteriores (trae fotos de ángulos que ya no se piden), se muestran
 * solo las fotos que tiene, en orden.
 */
export const ordenFotos = (tipo, fotos = []) => {
  const base = angulosDe(tipo);
  const con = new Set(fotos.map((f) => f.angulo));
  const extra = [...con].filter((a) => !base.includes(a));
  return extra.length ? [...base, ...extra].filter((a) => con.has(a)) : base;
};
export const labelAngulo = (a) => ANGULOS_INFO[a]?.label ?? a;

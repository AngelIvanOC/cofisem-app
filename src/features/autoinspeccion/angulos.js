// ============================================================
// Ángulos de la autoinspección por tipo de vehículo.
// Mantener en sync con supabase/functions/autoinspeccion/index.ts
// ============================================================

export const ANGULOS_INFO = {
  frontal: {
    label: "Frontal",
    instruccion: "Párate frente al vehículo a unos 3 metros. Que se vean completos los faros, la defensa y la placa.",
    orientacion: "horizontal",
  },
  trasera: {
    label: "Trasera",
    instruccion: "Párate detrás del vehículo a unos 3 metros. Que se vean las calaveras, la defensa y la placa.",
    orientacion: "horizontal",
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

export const ANGULOS_POR_TIPO = {
  auto: [
    "frontal",
    "trasera",
    "lateral_izq",
    "lateral_der",
    "tres_cuartos_del_izq",
    "tres_cuartos_tras_der",
    "parabrisas",
    "medallon",
    "vin",
    "odometro",
  ],
  camioneta: [
    "frontal",
    "trasera",
    "lateral_izq",
    "lateral_der",
    "tres_cuartos_del_izq",
    "tres_cuartos_tras_der",
    "parabrisas",
    "medallon",
    "vin",
    "odometro",
  ],
  moto: ["frontal", "trasera", "lateral_izq", "lateral_der", "vin", "odometro"],
};

export const TIPOS_VEHICULO = [
  { value: "auto", label: "Auto" },
  { value: "camioneta", label: "Camioneta" },
  { value: "moto", label: "Moto" },
];

export const angulosDe = (tipo) => ANGULOS_POR_TIPO[tipo] ?? ANGULOS_POR_TIPO.auto;
export const labelAngulo = (a) => ANGULOS_INFO[a]?.label ?? a;

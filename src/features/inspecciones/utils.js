export const nombreAgente = (i) =>
  [i?.agente?.nombre, i?.agente?.apellido].filter(Boolean).join(" ") || "—";

// "COFISEM CIVAC" -> "CIVAC". Lo que genera administración no lleva oficina.
export const nombreOficina = (i) =>
  (i?.oficinas?.nombre ?? "Sin oficina").replace(/^COFISEM\s+/i, "");

export const esVigente = (i) =>
  ["pendiente", "en_proceso"].includes(i?.estatus) && new Date(i?.expira_en) > new Date();

export const TIPO_LABEL = { auto: "Auto", camioneta: "Camioneta", moto: "Moto" };

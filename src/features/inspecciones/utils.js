export const nombreAgente = (i) =>
  [i?.agente?.nombre, i?.agente?.apellido].filter(Boolean).join(" ") || "—";

export const esVigente = (i) =>
  ["pendiente", "en_proceso"].includes(i?.estatus) && new Date(i?.expira_en) > new Date();

export const TIPO_LABEL = { auto: "Auto", camioneta: "Camioneta", moto: "Moto" };

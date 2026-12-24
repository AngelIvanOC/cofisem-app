export const nombreAgente = (i) =>
  [i?.agente?.nombre, i?.agente?.apellido].filter(Boolean).join(" ") || "—";

// "COFISEM CIVAC" -> "CIVAC". Lo que genera administración no lleva oficina.
export const nombreOficina = (i) =>
  (i?.oficinas?.nombre ?? "Sin oficina").replace(/^COFISEM\s+/i, "");

export const esVigente = (i) =>
  ["pendiente", "en_proceso"].includes(i?.estatus) && new Date(i?.expira_en) > new Date();

export const TIPO_LABEL = { auto: "Auto", camioneta: "Camioneta", moto: "Moto" };

// "COFISEM CIVAC" -> "CIVAC", a partir del nombre suelto de la oficina.
export const oficinaCorta = (nombre) => (nombre ? nombre.replace(/^COFISEM\s+/i, "") : "");

// Tipo de vehículo de la póliza (comisionesCalculo) -> tipo de inspección,
// que solo define qué fotos se piden.
export function tipoInspeccion(tipoPoliza) {
  const t = String(tipoPoliza ?? "").toUpperCase();
  if (/MOTO/.test(t)) return "moto";
  if (/PICKUP|CAMION|PESADO|COLECTIVO/.test(t)) return "camioneta";
  return t ? "auto" : null;
}

// Qué decir del número capturado al generar o corregir una inspección.
//   existe      una sola póliza válida (o ya se eligió la aseguradora)
//   varias      mismo número en varias aseguradoras: hay que elegir
//   no_aplica   solo existe en GAMAN / QUÁLITAS / otro ramo
//   nueva       no está registrada
export function clasificarPoliza(polizas, aseguradoraId) {
  const validas = [];
  for (const p of polizas) {
    // Una por aseguradora: la primera es la vigente más reciente.
    if (p.permitida && !validas.some((v) => v.aseguradora_id === p.aseguradora_id)) validas.push(p);
  }
  const elegida = aseguradoraId
    ? validas.find((p) => String(p.aseguradora_id) === String(aseguradoraId))
    : null;
  if (elegida) return { caso: "existe", poliza: elegida, validas };
  if (!aseguradoraId && validas.length === 1) return { caso: "existe", poliza: validas[0], validas };
  if (validas.length) return { caso: "varias", validas };
  if (polizas.length) return { caso: "no_aplica", poliza: polizas[0], validas };
  return { caso: "nueva", validas };
}

const PARTICULAS = new Set(["DE", "DEL", "LA", "LAS", "LOS", "Y", "SAN", "SANTA"]);

// "JUAN CARLOS DE LA CRUZ PEREZ" -> nombre(s) y apellidos. Es una sugerencia:
// el operador la revisa en el formulario.
export function partirNombre(completo) {
  const grupos = [];
  let prefijo = [];
  for (const p of String(completo ?? "").trim().toUpperCase().split(/\s+/).filter(Boolean)) {
    prefijo.push(p);
    if (PARTICULAS.has(p)) continue;
    grupos.push(prefijo.join(" "));
    prefijo = [];
  }
  if (prefijo.length) grupos.push(prefijo.join(" "));
  if (grupos.length < 2) return { nombre: grupos.join(" "), paterno: "", materno: "" };
  if (grupos.length === 2) return { nombre: grupos[0], paterno: grupos[1], materno: "" };
  return {
    nombre: grupos.slice(0, -2).join(" "),
    paterno: grupos.at(-2),
    materno: grupos.at(-1),
  };
}

// Color del campo al generar o corregir una inspección (AvisoPoliza).
export function tonoPoliza({ estado }, clase) {
  if (estado === "error") return "aviso";
  if (estado !== "lista" || !clase) return "neutro";
  if (clase.caso === "existe") return clase.poliza.cancelada ? "aviso" : "ok";
  return clase.caso === "nueva" ? "nueva" : "aviso";
}

// Datos de la inspección que sirven para capturar la póliza.
export function datosDeInspeccion(i, personaMoral) {
  const n = personaMoral
    ? { nombre: i.cliente_nombre?.trim().toUpperCase(), paterno: "", materno: "" }
    : partirNombre(i.cliente_nombre);
  return {
    aseguradora: i.aseguradora,
    num_serie: i.serie,
    telefono: i.cliente_telefono,
    asegurado_nombre_pila: n.nombre,
    asegurado_apellido_paterno: n.paterno,
    asegurado_apellido_materno: n.materno,
  };
}

// Color del campo en Nueva póliza (AvisoNuevaPoliza).
export function tonoNuevaPoliza({ busqueda, enlazadas }, yaRegistrada) {
  if (busqueda.estado === "error" || yaRegistrada) return yaRegistrada ? "error" : "neutro";
  if (busqueda.estado !== "lista") return "neutro";
  return enlazadas.length ? "ok" : "nueva";
}

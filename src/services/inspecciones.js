// ============================================================
// Servicio de autoinspecciones
//   - Agente (con sesión): lista, crear/reenviar (Edge Function
//     inspecciones-agente), extender/cancelar (RPC), fotos firmadas.
//   - Cliente (público): Edge Function autoinspeccion por token.
// ============================================================
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from "../supabaseClient";

export const BUCKET_INSPECCIONES = "inspecciones";
// El informe PDF va con los documentos de las pólizas (documentacionPoliza.js).
export const BUCKET_INFORMES = "corte-documentacion";

// Aseguradoras fuera de la autoinspección: Quálitas tiene la suya (Bdeo)
// y Gaman queda fuera de esta sección. La BD también las rechaza.
export const ASEGURADORAS_EXCLUIDAS = ["GAMAN", "QUALITAS", "QUÁLITAS"];

export const ESTATUS = {
  pendiente: { label: "Pendiente", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  en_proceso: { label: "En proceso", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  inspeccionado: { label: "Inspeccionado", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  expirado: { label: "Expirado", cls: "bg-gray-100 text-gray-600 border-gray-200" },
  cancelado: { label: "Cancelado", cls: "bg-red-50 text-red-700 border-red-200" },
};

export const VIGENCIAS = [
  { horas: 24, label: "24 horas" },
  { horas: 48, label: "48 horas" },
  { horas: 72, label: "72 horas" },
  { horas: 168, label: "7 días" },
];

export const linkInspeccion = (token) => `${window.location.origin}/inspeccion/${token}`;

export async function fetchAseguradorasInspeccion() {
  const { data, error } = await supabase
    .from("aseguradoras")
    .select("id, nombre")
    .order("nombre", { ascending: true });
  if (error) throw error;
  return (data ?? []).filter(
    (a) => !ASEGURADORAS_EXCLUIDAS.includes(String(a.nombre ?? "").trim().toUpperCase()),
  );
}

const CAMPOS_INSPECCION =
  "id, ticket, token, aseguradora_id, poliza_numero, poliza_cofisem_id, informe_path, informe_poliza, agente_id, oficina_id, tipo_vehiculo, serie, vehiculo_descripcion, cliente_nombre, cliente_email, cliente_telefono, estatus, fotos_requeridas, fotos_tomadas, expira_en, creado_en, iniciado_en, completado_en, cancelado_en, correo_enviado_en, ultimo_acceso_en, notas, aseguradoras(nombre), agente:usuarios!inspecciones_agente_id_fkey(nombre, apellido, email, telefono), oficinas(nombre)";

export async function fetchInspeccion(id) {
  const { data, error } = await supabase
    .from("inspecciones")
    .select(CAMPOS_INSPECCION)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchInspecciones({ desde, hasta, estatus, aseguradoraId, oficinaId, busqueda } = {}) {
  let q = supabase
    .from("inspecciones")
    .select(CAMPOS_INSPECCION)
    .order("creado_en", { ascending: false })
    .limit(1000);
  if (desde) q = q.gte("creado_en", `${desde}T00:00:00-06:00`);
  if (hasta) q = q.lte("creado_en", `${hasta}T23:59:59.999-06:00`);
  if (estatus) q = q.eq("estatus", estatus);
  if (aseguradoraId) q = q.eq("aseguradora_id", aseguradoraId);
  if (oficinaId === "sin") q = q.is("oficina_id", null);
  else if (oficinaId) q = q.eq("oficina_id", Number(oficinaId));
  const b = busqueda?.trim().replace(/[,()%]/g, "");
  if (b) q = q.or(`serie.ilike.%${b}%,poliza_numero.ilike.%${b}%,ticket.ilike.%${b}%,cliente_nombre.ilike.%${b}%`);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

async function invocarAgente(body) {
  const { data, error } = await supabase.functions.invoke("inspecciones-agente", {
    body: { ...body, origen: window.location.origin },
  });
  if (error) {
    let msg = error.message;
    try {
      const j = await error.context?.json?.();
      if (j?.error) msg = j.error;
    } catch {
      /* respuesta sin JSON */
    }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

export const crearInspeccion = (datos) => invocarAgente({ accion: "crear", datos });
export const reenviarInspeccion = (id, cliente_email) =>
  invocarAgente({ accion: "reenviar", id, cliente_email });

// Borra la inspección, sus datos y toda su carpeta de fotos. No se puede deshacer.
export const eliminarInspeccion = (id) => invocarAgente({ accion: "eliminar", id });

export async function extenderInspeccion(id, horas) {
  const { data, error } = await supabase.rpc("inspeccion_extender", { p_id: id, p_horas: horas });
  if (error) throw error;
  return data;
}

export async function cancelarInspeccion(id) {
  const { data, error } = await supabase.rpc("inspeccion_cancelar", { p_id: id });
  if (error) throw error;
  return data;
}

// ── Enlace con la póliza (supabase/inspecciones_poliza.sql) ──
// La BD enlaza sola por aseguradora + número. Aquí solo se consulta para
// avisar y llenar datos.
export const normPoliza = (v) =>
  String(v ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase().replace(/^0+/, "");

export const MIN_NUMERO_POLIZA = 4;

export const permiteInspeccion = (aseguradora) =>
  !ASEGURADORAS_EXCLUIDAS.includes(String(aseguradora ?? "").trim().toUpperCase());

// El PDF guardado en los documentos de la póliza es de una inspección.
export const esInformeInspeccion = (path) => /^inspecciones\//.test(path ?? "");

// Falta el PDF, o el que hay trae impreso otro número de póliza.
export const informePendiente = (i) =>
  i.estatus === "inspeccionado" &&
  (!i.informe_path || (i.informe_poliza ?? null) !== (i.poliza_numero ?? null));

export async function buscarPolizaPorNumero(numero) {
  const { data, error } = await supabase.rpc("inspeccion_buscar_poliza", { p_numero: numero });
  if (error) throw error;
  return data ?? [];
}

export async function inspeccionesDePoliza({ numero, aseguradora, serie }) {
  const { data, error } = await supabase.rpc("inspecciones_de_poliza", {
    p_numero: numero || null,
    p_aseguradora: aseguradora || null,
    p_serie: serie || null,
  });
  if (error) throw error;
  return data ?? [];
}

export async function asignarPolizaInspeccion(id, numero) {
  const { data, error } = await supabase.rpc("inspeccion_asignar_poliza", { p_id: id, p_numero: numero });
  if (error) throw error;
  return data;
}

export async function fetchFotosInspeccion(inspeccionId) {
  const { data, error } = await supabase
    .from("inspeccion_fotos")
    .select("id, angulo, storage_path, tomada_en, latitud, longitud, validacion_cliente, intentos")
    .eq("inspeccion_id", inspeccionId);
  if (error) throw error;
  const fotos = data ?? [];
  if (!fotos.length) return [];
  const { data: firmadas, error: e2 } = await supabase.storage
    .from(BUCKET_INSPECCIONES)
    .createSignedUrls(
      fotos.map((f) => f.storage_path),
      60 * 60,
    );
  if (e2) throw e2;
  return fotos.map((f, k) => ({ ...f, url: firmadas?.[k]?.signedUrl ?? null }));
}

export function suscribirInspecciones(onCambio) {
  const canal = supabase
    .channel(`inspecciones-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "inspecciones" }, onCambio)
    .subscribe();
  return () => supabase.removeChannel(canal);
}

export function mensajeWhatsApp(i) {
  return [
    `Hola ${i.cliente_nombre}, te comparto el enlace para la autoinspección de tu vehículo (folio ${i.ticket}).`,
    `Ábrelo desde tu celular y sigue las instrucciones para tomar las fotos:`,
    linkInspeccion(i.token),
    `Vigente hasta: ${fmtFechaHora(i.expira_en)}.`,
  ].join("\n");
}

export function fmtFechaHora(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ── Cliente público (sin sesión) ────────────────────────────
// fetch directo para no mandar el JWT de una sesión que pudiera existir.
export async function apiAutoinspeccion(token, accion, extra = {}) {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/autoinspeccion`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({ token, accion, ...extra }),
  });
  let data = null;
  try {
    data = await r.json();
  } catch {
    /* sin cuerpo */
  }
  if (!r.ok) {
    const err = new Error(data?.error ?? `Error ${r.status}`);
    err.codigo = data?.error;
    err.status = r.status;
    err.datos = data;
    throw err;
  }
  return data;
}

export async function subirFotoFirmada(path, token, blob) {
  const { error } = await supabase.storage
    .from(BUCKET_INSPECCIONES)
    .uploadToSignedUrl(path, token, blob, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
}

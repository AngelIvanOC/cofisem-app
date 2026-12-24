// Informe PDF de una autoinspección: se descarga desde el detalle y se guarda
// en corte-documentacion para enlazarlo a la póliza ("Fotos del vehículo").
// Lo sube el celular del cliente al finalizar; si no pudo, o si después cambió
// el número de póliza, lo genera la app del agente (asegurarInforme).
import { supabase } from "../supabaseClient";
import {
  apiAutoinspeccion,
  BUCKET_INFORMES,
  ESTATUS,
  fetchFotosInspeccion,
  fetchInspeccion,
  fmtFechaHora,
  informePendiente,
} from "./inspecciones";
import { ordenFotos, labelAngulo } from "../features/autoinspeccion/angulos";

// Fotos reducidas: el informe pesa ~1 MB en vez de ~4 MB (Storage limitado).
// Las originales siguen en la inspección.
const LADO_MAX = 1100;

async function aDataURL(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Foto no disponible (${r.status})`);
  const b = await r.blob();
  try {
    const bmp = await createImageBitmap(b);
    const escala = Math.min(1, LADO_MAX / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * escala);
    c.height = Math.round(bmp.height * escala);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    return c.toDataURL("image/jpeg", 0.75);
  } catch {
    /* navegador sin createImageBitmap: va la original */
  }
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = rej;
    fr.readAsDataURL(b);
  });
}

const TIPO = { auto: "Auto", camioneta: "Camioneta", moto: "Moto" };

async function construirInforme(i, fotos, { exigirFotos = false } = {}) {
  const [{ pdf }, { default: InspeccionPDF }, { createElement }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("../components/pdf/InspeccionPDF"),
    import("react"),
  ]);
  const porAngulo = Object.fromEntries(fotos.map((f) => [f.angulo, f]));
  const lista = await Promise.all(
    ordenFotos(i.tipo_vehiculo, fotos).map(async (a) => {
      const f = porAngulo[a];
      const src = f?.url ? await aDataURL(f.url).catch((e) => {
        if (exigirFotos) throw e;
        return null;
      }) : null;
      const geo = f?.latitud != null ? ` · ${f.latitud.toFixed(5)}, ${f.longitud.toFixed(5)}` : "";
      return { titulo: labelAngulo(a), src, sub: f ? `${fmtFechaHora(f.tomada_en)}${geo}` : "" };
    }),
  );
  const data = {
    inspeccion: i,
    estatus: ESTATUS[i.estatus]?.label ?? i.estatus,
    generado: fmtFechaHora(new Date().toISOString()),
    datos: [
      ["Aseguradora", i.aseguradoras?.nombre],
      ["Tipo de vehículo", TIPO[i.tipo_vehiculo]],
      ["Número de serie", i.serie],
      ["Póliza", i.poliza_numero],
      ["Vehículo", i.vehiculo_descripcion],
      ["Fotos", `${i.fotos_tomadas} de ${i.fotos_requeridas}`],
      ["Registro", fmtFechaHora(i.creado_en)],
      ["Completada", i.completado_en ? fmtFechaHora(i.completado_en) : ""],
      ["Vigencia del link", fmtFechaHora(i.expira_en)],
    ],
    asegurado: [
      ["Nombre", i.cliente_nombre],
      ["Correo", i.cliente_email],
      ["Teléfono", i.cliente_telefono],
    ],
    agente: [
      ["Nombre", [i.agente?.nombre, i.agente?.apellido].filter(Boolean).join(" ")],
      ["Correo", i.agente?.email],
      ["Oficina", i.oficinas?.nombre],
    ],
    fotos: lista,
  };
  return pdf(createElement(InspeccionPDF, { data })).toBlob();
}

export async function descargarInformePDF(i, fotos) {
  const blob = await construirInforme(i, fotos);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Inspeccion_${i.ticket}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ── Guardado para la póliza ─────────────────────────────────
const enCurso = new Map(); // id → Promise, para no generarlo dos veces a la vez

// Genera y registra el informe si falta o trae otro número de póliza. Regresa
// la inspección al día, o null si el usuario no puede verla o no aplica.
export function asegurarInforme(id) {
  if (!enCurso.has(id)) {
    enCurso.set(
      id,
      generarInforme(id).finally(() => enCurso.delete(id)),
    );
  }
  return enCurso.get(id);
}

async function generarInforme(id) {
  const i = await fetchInspeccion(id);
  if (!i) return null;
  if (!informePendiente(i)) return i;
  const blob = await construirInforme(i, await fetchFotosInspeccion(id), { exigirFotos: true });
  const { error } = await supabase.storage
    .from(BUCKET_INFORMES)
    .upload(`inspecciones/${i.id}/Inspeccion_${i.ticket}.pdf`, blob, {
      contentType: "application/pdf",
      upsert: true,
    });
  if (error) throw error;
  const { data, error: e2 } = await supabase.rpc("inspeccion_guardar_informe", { p_id: id });
  if (e2) throw e2;
  return data;
}

// Desde el celular del cliente (sin sesión), justo antes de finalizar.
export async function subirInformeCliente(token, ins) {
  const firma = await apiAutoinspeccion(token, "firmar_informe");
  const blob = await construirInforme(
    {
      ...ins,
      estatus: "inspeccionado",
      completado_en: new Date().toISOString(),
      fotos_tomadas: firma.fotos.length,
      aseguradoras: { nombre: ins.aseguradora },
      oficinas: { nombre: ins.oficina },
    },
    firma.fotos,
    { exigirFotos: true },
  );
  const { error } = await supabase.storage
    .from(BUCKET_INFORMES)
    .uploadToSignedUrl(firma.path, firma.token, blob, { contentType: "application/pdf", upsert: true });
  if (error) throw error;
}

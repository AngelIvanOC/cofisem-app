// ============================================================
// inspecciones-agente — acciones del agente (requiere sesión)
//   crear:    inserta la inspección (con la RLS del agente), arma el
//             link /inspeccion/:token y manda el correo al cliente.
//   reenviar: vuelve a mandar el correo de una inspección vigente.
//   eliminar: borra la carpeta de fotos <id>/ del bucket y el registro
//             (con sus fotos en inspeccion_fotos). El informe PDF se
//             conserva si está enlazado a una póliza: es su respaldo.
//
// Correo: Resend (secreto RESEND_API_KEY; remitente en
// INSPECCIONES_EMAIL_FROM). Sin llave, responde correo.enviado=false
// y el agente comparte el link por WhatsApp o copiándolo.
// ============================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY")!;

const TIPOS = ["auto", "camioneta", "moto"];
const BUCKET = "inspecciones";
const BUCKET_INFORMES = "corte-documentacion";

function origenValido(origen: unknown): string {
  const o = typeof origen === "string" ? origen.trim().replace(/\/+$/, "") : "";
  if (/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o)) return o;
  if (/^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?$/i.test(o)) return o;
  return (Deno.env.get("APP_URL") ?? "").replace(/\/+$/, "");
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

function fmtFecha(iso: string) {
  return new Date(iso).toLocaleString("es-MX", {
    timeZone: "America/Mexico_City",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function htmlCorreo(i: Record<string, unknown>, aseguradora: string, link: string) {
  return `<!doctype html><html><body style="margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#111827">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 0"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;max-width:94%">
<tr><td style="background:#13193a;padding:22px 28px;color:#ffffff">
<div style="font-size:20px;font-weight:bold;letter-spacing:.5px">COFISEM</div>
<div style="font-size:12px;opacity:.7;margin-top:2px">Autoinspección vehicular</div></td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 12px;font-size:16px">Hola <b>${esc(i.cliente_nombre)}</b>,</p>
<p style="margin:0 0 16px;font-size:14px;line-height:1.55">Tu agente de Cofisem te envió una solicitud de autoinspección para tu vehículo asegurado con <b>${esc(aseguradora)}</b>. Solo necesitas tu celular: abre el enlace y sigue las instrucciones para tomar las fotos.</p>
<table cellpadding="0" cellspacing="0" style="font-size:13px;margin:0 0 20px;color:#374151">
<tr><td style="padding:2px 12px 2px 0;color:#6b7280">Folio</td><td><b>${esc(i.ticket)}</b></td></tr>
<tr><td style="padding:2px 12px 2px 0;color:#6b7280">Número de serie</td><td>${esc(i.serie)}</td></tr>
<tr><td style="padding:2px 12px 2px 0;color:#6b7280">Vigente hasta</td><td>${esc(fmtFecha(String(i.expira_en)))}</td></tr>
</table>
<p style="text-align:center;margin:0 0 20px"><a href="${esc(link)}" style="display:inline-block;background:#13193a;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:12px;font-size:15px">Iniciar inspección</a></p>
<p style="margin:0 0 6px;font-size:12px;color:#6b7280">Si el botón no funciona, copia este enlace en el navegador de tu celular:</p>
<p style="margin:0 0 18px;font-size:12px;word-break:break-all"><a href="${esc(link)}" style="color:#1447e6">${esc(link)}</a></p>
<p style="margin:0;font-size:12px;color:#6b7280;line-height:1.5">Te recomendamos hacerlo de día o en un lugar bien iluminado, con el vehículo limpio y espacio para rodearlo.</p>
</td></tr>
<tr><td style="background:#f9fafb;padding:14px 28px;font-size:11px;color:#9ca3af">Este correo fue generado por Cofisem. Si no reconoces esta solicitud, ignóralo.</td></tr>
</table></td></tr></table></body></html>`;
}

async function enviarCorreo(
  i: Record<string, unknown>,
  aseguradora: string,
  link: string,
): Promise<{ enviado: boolean; motivo?: string }> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!i.cliente_email) return { enviado: false, motivo: "sin_correo" };
  if (!key) return { enviado: false, motivo: "sin_proveedor" };
  const from = Deno.env.get("INSPECCIONES_EMAIL_FROM") ?? "Cofisem <onboarding@resend.dev>";
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [i.cliente_email],
      subject: `Autoinspección de tu vehículo · Folio ${i.ticket}`,
      html: htmlCorreo(i, aseguradora, link),
    }),
  });
  if (!r.ok) {
    const t = await r.text();
    console.error("Resend", r.status, t);
    return { enviado: false, motivo: "error_proveedor" };
  }
  return { enviado: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ error: "No autorizado" }, 401);

  // Cliente con el JWT del agente: la RLS decide qué puede ver/crear.
  const userDb = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const adminDb = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: u, error: uErr } = await userDb.auth.getUser(auth.slice(7));
  if (uErr || !u?.user) return json({ error: "Sesión no válida" }, 401);

  let body: Record<string, any>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Cuerpo inválido" }, 400);
  }
  const origen = origenValido(body.origen);
  if (!origen) return json({ error: "No se pudo determinar la URL de la app" }, 400);

  try {
    if (body.accion === "crear") {
      const d = body.datos ?? {};
      const horas = Number(d.vigencia_horas ?? 72);
      if (!TIPOS.includes(d.tipo_vehiculo)) return json({ error: "Tipo de vehículo inválido" }, 400);
      if (!d.cliente_nombre?.trim()) return json({ error: "Falta el nombre del cliente" }, 400);
      if (!d.serie?.trim()) return json({ error: "Falta el número de serie" }, 400);
      if (!(horas >= 1 && horas <= 24 * 30)) return json({ error: "Vigencia inválida" }, 400);

      const { data: ins, error } = await userDb
        .from("inspecciones")
        .insert({
          aseguradora_id: Number(d.aseguradora_id),
          poliza_numero: d.poliza_numero?.trim() || null,
          tipo_vehiculo: d.tipo_vehiculo,
          serie: d.serie,
          vehiculo_descripcion: d.vehiculo_descripcion?.trim() || null,
          cliente_nombre: d.cliente_nombre.trim(),
          cliente_email: d.cliente_email?.trim().toLowerCase() || null,
          cliente_telefono: d.cliente_telefono?.replace(/\D/g, "") || null,
          expira_en: new Date(Date.now() + horas * 3600_000).toISOString(),
          notas: d.notas?.trim() || null,
        })
        .select("*, aseguradoras(nombre)")
        .single();
      if (error) return json({ error: error.message }, 400);

      const link = `${origen}/inspeccion/${ins.token}`;
      const correo = await enviarCorreo(ins, ins.aseguradoras?.nombre ?? "", link);
      if (correo.enviado) {
        await adminDb
          .from("inspecciones")
          .update({ correo_enviado_en: new Date().toISOString() })
          .eq("id", ins.id);
      }
      return json({ inspeccion: ins, link, correo });
    }

    if (body.accion === "reenviar") {
      const { data: ins, error } = await userDb
        .from("inspecciones")
        .select("*, aseguradoras(nombre)")
        .eq("id", body.id)
        .maybeSingle();
      if (error) return json({ error: error.message }, 400);
      if (!ins) return json({ error: "Inspección no encontrada" }, 404);
      const { data: puede } = await userDb.rpc("inspeccion_puede_gestionar", { p_id: ins.id });
      if (!puede) return json({ error: "No tienes permiso sobre esta inspección" }, 403);
      if (!["pendiente", "en_proceso"].includes(ins.estatus) || new Date(ins.expira_en) < new Date()) {
        return json({ error: "La inspección no está vigente" }, 400);
      }
      if (body.cliente_email) {
        const email = String(body.cliente_email).trim().toLowerCase();
        await adminDb.from("inspecciones").update({ cliente_email: email }).eq("id", ins.id);
        ins.cliente_email = email;
      }
      const link = `${origen}/inspeccion/${ins.token}`;
      const correo = await enviarCorreo(ins, ins.aseguradoras?.nombre ?? "", link);
      if (correo.enviado) {
        await adminDb
          .from("inspecciones")
          .update({ correo_enviado_en: new Date().toISOString() })
          .eq("id", ins.id);
      }
      return json({ link, correo });
    }

    if (body.accion === "eliminar") {
      // Borra la inspección completa: la carpeta <id>/ del bucket y el
      // registro (inspeccion_fotos se va en cascada). Mismo permiso que
      // cancelar: el agente que la generó o ADMINISTRACION.
      const { data: ins, error } = await userDb
        .from("inspecciones")
        .select("id, ticket, poliza_cofisem_id, informe_path")
        .eq("id", body.id)
        .maybeSingle();
      if (error) return json({ error: error.message }, 400);
      if (!ins) return json({ error: "Inspección no encontrada" }, 404);
      const { data: puede } = await userDb.rpc("inspeccion_puede_gestionar", { p_id: ins.id });
      if (!puede) return json({ error: "No tienes permiso sobre esta inspección" }, 403);

      // Rutas: lo que hay en la carpeta + lo registrado en inspeccion_fotos.
      const rutas = new Set<string>();
      for (let offset = 0; ; offset += 1000) {
        const { data: archivos, error: lErr } = await adminDb.storage
          .from(BUCKET)
          .list(ins.id, { limit: 1000, offset });
        if (lErr) return json({ error: `No se pudo leer la carpeta de fotos: ${lErr.message}` }, 500);
        for (const a of archivos ?? []) if (a.name) rutas.add(`${ins.id}/${a.name}`);
        if (!archivos || archivos.length < 1000) break;
      }
      const { data: fotos } = await adminDb
        .from("inspeccion_fotos")
        .select("storage_path")
        .eq("inspeccion_id", ins.id);
      for (const f of fotos ?? []) if (f.storage_path) rutas.add(f.storage_path);

      const lista = [...rutas];
      for (let k = 0; k < lista.length; k += 100) {
        const { error: rErr } = await adminDb.storage.from(BUCKET).remove(lista.slice(k, k + 100));
        if (rErr) return json({ error: `No se pudieron borrar las fotos: ${rErr.message}` }, 500);
      }

      if (ins.informe_path && !ins.poliza_cofisem_id) {
        await adminDb.storage.from(BUCKET_INFORMES).remove([ins.informe_path]);
      }

      const { error: dErr } = await adminDb.from("inspecciones").delete().eq("id", ins.id);
      if (dErr) return json({ error: dErr.message }, 400);
      return json({ eliminada: ins.ticket, fotos_borradas: lista.length });
    }

    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Error interno" }, 500);
  }
});

// ============================================================
// autoinspeccion — acceso PÚBLICO del cliente (sin login).
// Todo pasa por aquí: valida token, vigencia y estatus con service
// role. El token nunca es el id y la tabla no se expone al público.
//
// Acciones (POST { token, accion, ... }):
//   obtener        datos prellenados, ángulos y fotos ya tomadas
//   aceptar        términos aceptados → en_proceso (confirma correo/tel)
//   firmar_subida  signed upload URL para <id>/<angulo>.jpg
//   registrar_foto valida que se subió y guarda fecha/ubicación/validación
//   finalizar      todas las fotos → inspeccionado (+ aviso al agente)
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

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const BUCKET = "inspecciones";

// Mantener en sync con src/features/autoinspeccion/angulos.js
const ANGULOS: Record<string, string[]> = {
  // 6 exteriores (frente, atrás y dos por lado) + VIN + odómetro.
  auto: [
    "frontal", "lateral_izq_del", "lateral_izq_tras", "trasera",
    "lateral_der_tras", "lateral_der_del", "vin", "odometro",
  ],
  moto: ["frontal", "trasera", "lateral_izq", "lateral_der", "vin", "odometro"],
};
ANGULOS.camioneta = ANGULOS.auto;

const angulosDe = (tipo: string) => ANGULOS[tipo] ?? ANGULOS.auto;
const VIGENTES = ["pendiente", "en_proceso"];

async function cargar(token: unknown) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return null;
  const { data } = await db
    .from("inspecciones")
    .select("*, aseguradoras(nombre)")
    .eq("token", token)
    .maybeSingle();
  if (!data) return null;
  // Vencida pero el cron aún no pasa: se marca aquí mismo.
  if (VIGENTES.includes(data.estatus) && new Date(data.expira_en) < new Date()) {
    await db.from("inspecciones").update({ estatus: "expirado" }).eq("id", data.id);
    data.estatus = "expirado";
  }
  return data;
}

function publico(i: Record<string, any>) {
  return {
    ticket: i.ticket,
    aseguradora: i.aseguradoras?.nombre ?? "",
    tipo_vehiculo: i.tipo_vehiculo,
    serie: i.serie,
    vehiculo_descripcion: i.vehiculo_descripcion,
    poliza_numero: i.poliza_numero,
    cliente_nombre: i.cliente_nombre,
    cliente_email: i.cliente_email,
    cliente_telefono: i.cliente_telefono,
    estatus: i.estatus,
    expira_en: i.expira_en,
    terminos_aceptados: !!i.terminos_aceptados_en,
    completado_en: i.completado_en,
    angulos: angulosDe(i.tipo_vehiculo),
  };
}

async function fotosDe(id: string) {
  const { data } = await db
    .from("inspeccion_fotos")
    .select("angulo, storage_path, tomada_en, intentos")
    .eq("inspeccion_id", id);
  const fotos = data ?? [];
  if (!fotos.length) return [];
  const { data: firmadas } = await db.storage
    .from(BUCKET)
    .createSignedUrls(fotos.map((f) => f.storage_path), 60 * 30);
  return fotos.map((f, k) => ({
    angulo: f.angulo,
    tomada_en: f.tomada_en,
    intentos: f.intentos,
    url: firmadas?.[k]?.signedUrl ?? null,
  }));
}

async function avisarAgente(i: Record<string, any>) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return;
  const { data: ag } = await db.from("usuarios").select("email, nombre").eq("id", i.agente_id).maybeSingle();
  if (!ag?.email) return;
  const from = Deno.env.get("INSPECCIONES_EMAIL_FROM") ?? "Cofisem <onboarding@resend.dev>";
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [ag.email],
      subject: `Inspección ${i.ticket} completada`,
      html: `<p>Hola ${ag.nombre ?? ""},</p><p>El cliente <b>${String(i.cliente_nombre).replace(/</g, "&lt;")}</b> terminó la autoinspección <b>${i.ticket}</b> (serie ${i.serie}). Ya puedes revisar las fotos en la sección Inspecciones de Cofisem.</p>`,
    }),
  }).catch((e) => console.error("aviso agente", e));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  let body: Record<string, any>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Cuerpo inválido" }, 400);
  }

  try {
    const i = await cargar(body.token);
    if (!i) return json({ error: "no_encontrada" }, 404);

    if (body.accion === "obtener") {
      await db.from("inspecciones").update({ ultimo_acceso_en: new Date().toISOString() }).eq("id", i.id);
      const fotos = VIGENTES.includes(i.estatus) || i.estatus === "inspeccionado" ? await fotosDe(i.id) : [];
      return json({ inspeccion: publico(i), fotos });
    }

    // A partir de aquí todo requiere que esté vigente.
    if (!VIGENTES.includes(i.estatus)) {
      return json({ error: i.estatus, inspeccion: publico(i) }, 409);
    }

    if (body.accion === "aceptar") {
      const cambios: Record<string, unknown> = {
        terminos_aceptados_en: i.terminos_aceptados_en ?? new Date().toISOString(),
        iniciado_en: i.iniciado_en ?? new Date().toISOString(),
        estatus: "en_proceso",
      };
      const email = typeof body.cliente_email === "string" ? body.cliente_email.trim().toLowerCase() : "";
      if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) cambios.cliente_email = email;
      const tel = typeof body.cliente_telefono === "string" ? body.cliente_telefono.replace(/\D/g, "") : "";
      if (tel.length >= 10) cambios.cliente_telefono = tel;
      const { data } = await db
        .from("inspecciones")
        .update(cambios)
        .eq("id", i.id)
        .select("*, aseguradoras(nombre)")
        .single();
      return json({ inspeccion: publico(data) });
    }

    const angulos = angulosDe(i.tipo_vehiculo);

    if (body.accion === "firmar_subida") {
      if (!i.terminos_aceptados_en) return json({ error: "terminos" }, 409);
      if (!angulos.includes(body.angulo)) return json({ error: "Ángulo inválido" }, 400);
      const path = `${i.id}/${body.angulo}.jpg`;
      const { data, error } = await db.storage
        .from(BUCKET)
        .createSignedUploadUrl(path, { upsert: true });
      if (error) return json({ error: error.message }, 500);
      return json({ path, token: data.token, signedUrl: data.signedUrl });
    }

    if (body.accion === "registrar_foto") {
      if (!angulos.includes(body.angulo)) return json({ error: "Ángulo inválido" }, 400);
      const path = `${i.id}/${body.angulo}.jpg`;
      const { data: lista } = await db.storage
        .from(BUCKET)
        .list(i.id, { search: `${body.angulo}.jpg` });
      if (!lista?.some((o) => o.name === `${body.angulo}.jpg`)) {
        return json({ error: "La foto no se subió" }, 400);
      }
      const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);
      const { data: previa } = await db
        .from("inspeccion_fotos")
        .select("id, intentos")
        .eq("inspeccion_id", i.id)
        .eq("angulo", body.angulo)
        .maybeSingle();
      const fila = {
        inspeccion_id: i.id,
        angulo: body.angulo,
        storage_path: path,
        tomada_en: typeof body.tomada_en === "string" ? body.tomada_en : new Date().toISOString(),
        latitud: num(body.latitud),
        longitud: num(body.longitud),
        validacion_cliente: body.validacion && typeof body.validacion === "object" ? body.validacion : null,
        intentos: (previa?.intentos ?? 0) + 1,
      };
      const { error } = await db.from("inspeccion_fotos").upsert(fila, { onConflict: "inspeccion_id,angulo" });
      if (error) return json({ error: error.message }, 500);
      const { count } = await db
        .from("inspeccion_fotos")
        .select("id", { count: "exact", head: true })
        .eq("inspeccion_id", i.id);
      await db.from("inspecciones").update({ fotos_tomadas: count ?? 0 }).eq("id", i.id);
      const { data: firmada } = await db.storage.from(BUCKET).createSignedUrl(path, 60 * 30);
      return json({ ok: true, fotos_tomadas: count ?? 0, url: firmada?.signedUrl ?? null });
    }

    if (body.accion === "finalizar") {
      const { data: fotos } = await db
        .from("inspeccion_fotos")
        .select("angulo")
        .eq("inspeccion_id", i.id);
      const tomadas = new Set((fotos ?? []).map((f) => f.angulo));
      const faltan = angulos.filter((a) => !tomadas.has(a));
      if (faltan.length) return json({ error: "faltan_fotos", faltan }, 400);
      const { data } = await db
        .from("inspecciones")
        .update({
          estatus: "inspeccionado",
          completado_en: new Date().toISOString(),
          fotos_tomadas: tomadas.size,
        })
        .eq("id", i.id)
        .select("*, aseguradoras(nombre)")
        .single();
      await avisarAgente(data);
      return json({ inspeccion: publico(data) });
    }

    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Error interno" }, 500);
  }
});

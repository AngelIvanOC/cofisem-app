// Alta de usuarios. Solo ADMINISTRACION. Crea la cuenta de Auth y su perfil en
// public.usuarios, para que el registro público de Supabase pueda estar cerrado.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const responder = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return responder(401, { error: "No autorizado: falta token." });

    const adminClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const { data: caller, error: callerErr } = await adminClient.auth.getUser(token);
    if (callerErr || !caller?.user) {
      return responder(401, { error: "No autorizado: sesión inválida." });
    }
    const { data: perfil } = await adminClient
      .from("usuarios")
      .select("roles(nombre)")
      .eq("id", caller.user.id)
      .maybeSingle();
    if (perfil?.roles?.nombre !== "ADMINISTRACION") {
      return responder(403, { error: "No autorizado: solo un administrador puede crear usuarios." });
    }

    const datos = await req.json();
    const nombre = String(datos.nombre ?? "").trim();
    const apellido = String(datos.apellido ?? "").trim();
    const email = String(datos.email ?? "").trim();
    const password = String(datos.password ?? "");
    const rol_id = Number(datos.rol_id);
    const oficina_id = datos.oficina_id ? Number(datos.oficina_id) : null;

    if (!nombre || !email || !rol_id) {
      return responder(400, { error: "Faltan nombre, correo o rol." });
    }
    if (password.length < 6) {
      return responder(400, { error: "La contraseña debe tener al menos 6 caracteres." });
    }

    const { data: creado, error: authError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (authError) {
      const repetido = authError.code === "email_exists";
      return responder(400, {
        error: repetido ? "Ya existe un usuario con ese correo." : authError.message,
      });
    }

    const id = creado.user.id;
    const { error: perfilError } = await adminClient.from("usuarios").insert({
      id, nombre, apellido, email, rol_id, oficina_id, contrasena: password, activo: true,
    });
    if (perfilError) {
      // Sin perfil no podría entrar, y el correo quedaría ocupado.
      await adminClient.auth.admin.deleteUser(id);
      return responder(400, { error: "No se pudo guardar el perfil: " + perfilError.message });
    }

    return responder(200, { ok: true, id });
  } catch (e) {
    return responder(500, { error: "Error interno: " + e.message });
  }
});

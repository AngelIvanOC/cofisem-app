// Puente con la alarma nativa (android/.../GuardiaPlugin.java) y vínculo
// del celular con el ajustador. Ver src/supabase/app_ajustadores.sql.
import { registerPlugin } from "@capacitor/core";
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from "../../src/supabaseClient";

export const Guardia = registerPlugin("Guardia");

// La alarma usa un token propio del celular, así sigue sonando aunque la
// sesión expire. Si ya está vinculado a este ajustador no hace nada.
export async function vincularCelular(usuarioId) {
  const estado = await Guardia.estado();
  if (estado.usuarioId === usuarioId) return;
  if (estado.usuarioId) await Guardia.desvincular();
  const { data, error } = await supabase.rpc("ajustador_vincular_dispositivo", {
    p_modelo: estado.modelo,
    p_version: estado.version,
  });
  if (error) throw error;
  await Guardia.vincular({
    url: SUPABASE_URL,
    key: SUPABASE_ANON_KEY,
    token: data.token,
    canal: data.canal,
    usuarioId,
  });
}

// Marcas que cierran las apps en segundo plano si no se les da permiso aparte.
const CIERRAN_APPS = ["xiaomi", "redmi", "poco", "oppo", "realme", "oneplus", "vivo", "huawei", "honor"];
const XIAOMI = ["xiaomi", "redmi", "poco"];

// Lo que hace falta para que suene siempre. `listo: null` = Android no deja
// consultarlo; el ajustador confirma que ya lo activó.
export function requisitos(estado) {
  const marca = estado.fabricante;
  return [
    { id: "notificaciones", titulo: "Notificaciones", texto: "Para avisarte del siniestro", listo: estado.notificaciones },
    { id: "bateria", titulo: "Sin ahorro de batería", texto: "Para que suene con el celular guardado", listo: estado.bateria },
    { id: "pantalla", titulo: "Pantalla completa", texto: "Para ver la alarma con el celular bloqueado", listo: estado.pantalla },
    CIERRAN_APPS.includes(marca) && { id: "inicio", titulo: "Inicio automático", texto: "Busca Cofisem Ajustadores en la lista y enciéndelo", listo: null },
    XIAOMI.includes(marca) && { id: "bloqueo", titulo: "Mostrar en pantalla bloqueada", texto: "Enciende también las ventanas en segundo plano", listo: null },
  ].filter(Boolean);
}

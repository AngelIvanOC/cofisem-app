import { supabase } from "../supabaseClient";

// supabase-js solo dice "non-2xx status code"; el motivo viene en la respuesta.
async function invocar(funcion, body) {
  const { error } = await supabase.functions.invoke(funcion, { body });
  if (!error) return;
  const detalle = await error.context?.json?.().catch(() => null);
  throw new Error(detalle?.error || error.message);
}

export const crearUsuario = (datos) => invocar("crear-usuario", datos);

// cambios: { password } y/o { email }. Con password también se actualiza la
// que el admin ve con el ojo en Usuarios.
export const actualizarAcceso = (userId, cambios) =>
  invocar("actualizar-password", { user_id: userId, ...cambios });

export async function fetchOperadores() {
  // 1. Obtener el id del rol "operador"
  const { data: rol, error: eRol } = await supabase
    .from("roles")
    .select("id")
    .ilike("nombre", "operador")
    .maybeSingle();

  if (eRol) throw eRol;
  if (!rol) return [];

  // 2. Traer usuarios activos con ese rol_id
  const { data, error } = await supabase
    .from("usuarios")
    .select("id, nombre, apellido, oficinas(nombre)")
    .eq("rol_id", rol.id)
    .eq("activo", true)
    .order("nombre");

  if (error) throw error;
  return data ?? [];
}

export async function fetchOperadoresPorOficina(oficinaId) {
  if (!oficinaId) return [];

  const { data: rol, error: eRol } = await supabase
    .from("roles")
    .select("id")
    .ilike("nombre", "operador")
    .maybeSingle();

  if (eRol) throw eRol;
  if (!rol) return [];

  const { data, error } = await supabase
    .from("usuarios")
    .select("id, nombre, apellido")
    .eq("rol_id", rol.id)
    .eq("oficina_id", oficinaId)
    .eq("activo", true)
    .order("nombre");

  if (error) throw error;
  return data ?? [];
}

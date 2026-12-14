import { supabase } from "../supabaseClient";

async function nextCodigo() {
  const { data } = await supabase.from("vendedores").select("codigo");
  const nums = (data ?? [])
    .map(v => parseInt(v.codigo, 10))
    .filter(n => !isNaN(n) && n > 0);
  return nums.length === 0 ? "1" : String(Math.max(...nums) + 1);
}

// Nombre completo normalizado: mayúsculas, sin acentos y sin espacios dobles.
export function normalizarNombreVendedor(nombre, apellido) {
  return [nombre, apellido]
    .filter(Boolean)
    .join(" ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Evita registrar a la misma persona dos veces (Gaman y Cofisem comparten la tabla).
async function validarNombreUnico(nombre, apellido, excluirId = null) {
  const { data, error } = await supabase
    .from("vendedores")
    .select("id, nombre, apellido, codigo, oficina");
  if (error) throw error;
  const buscado = normalizarNombreVendedor(nombre, apellido);
  const dup = (data ?? []).find(
    v => v.id !== excluirId && normalizarNombreVendedor(v.nombre, v.apellido) === buscado,
  );
  if (dup) {
    throw new Error(
      `Nombre duplicado: ya existe el vendedor ${dup.nombre} ${dup.apellido || ""} ` +
      `(código ${dup.codigo || "—"}, oficina ${dup.oficina || "—"}). Usa ese registro en lugar de crear otro.`,
    );
  }
}

function errorDuplicado(error) {
  if (error?.code === "23505") {
    return new Error("Nombre duplicado: ya existe un vendedor con ese nombre. Usa ese registro en lugar de crear otro.");
  }
  return error;
}

export async function fetchVendedores(oficina) {
  let q = supabase
    .from("vendedores")
    .select("id, nombre, apellido, telefono, email, oficina, codigo, activo")
    .order("nombre");
  if (oficina) q = q.eq("oficina", oficina);
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

export async function crearVendedor(form, creadoPor) {
  const nombre   = form.nombre.toUpperCase().trim();
  const apellido = [form.apellido1, form.apellido2].filter(Boolean).map(s => s.toUpperCase().trim()).join(" ") || null;
  await validarNombreUnico(nombre, apellido);
  const codigo = await nextCodigo();
  const { data, error } = await supabase
    .from("vendedores")
    .insert({
      nombre,
      apellido,
      telefono:   form.telefono?.trim() || null,
      email:      form.email?.trim() || null,
      codigo,
      oficina:    form.oficina?.trim() || null,
      creado_por: creadoPor,
    })
    .select()
    .single();
  if (error) throw errorDuplicado(error);
  return data;
}

export async function actualizarVendedor(id, form) {
  const nombre   = form.nombre.toUpperCase().trim();
  const apellido = [form.apellido1, form.apellido2].filter(Boolean).map(s => s.toUpperCase().trim()).join(" ") || null;
  await validarNombreUnico(nombre, apellido, id);
  const { error } = await supabase
    .from("vendedores")
    .update({
      nombre,
      apellido,
      telefono: form.telefono?.trim() || null,
      email:    form.email?.trim() || null,
    })
    .eq("id", id);
  if (error) throw errorDuplicado(error);
}

export async function toggleActivo(id, activo) {
  const { error } = await supabase
    .from("vendedores")
    .update({ activo })
    .eq("id", id);
  if (error) throw error;
}

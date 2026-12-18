import { supabase } from "../supabaseClient";
import { traerTodoConError } from "../utils/supabasePaginado";

export async function fetchClientes() {
  const { data, error } = await traerTodoConError(() => supabase
    .from("clientes")
    .select("id, nombre, apellido, rfc, curp, telefono, email, direccion, calle, numero_ext, numero_int, colonia, ciudad, estado, cp, activo, polizas(id)")
    .order("nombre"));
  if (error) throw error;
  return data.map(c => ({ ...c, polizasCount: c.polizas?.length ?? 0 }));
}

export async function crearCliente(form, creadoPor) {
  const { data, error } = await supabase
    .from("clientes")
    .insert({
      nombre:     form.nombre.toUpperCase().trim(),
      apellido:   [form.apellido1, form.apellido2].filter(Boolean).map(s => s.toUpperCase().trim()).join(" ") || null,
      rfc:        form.rfc.toUpperCase().trim(),
      curp:       form.curp?.toUpperCase().trim() || null,
      telefono:   form.telefono?.trim() || null,
      email:      form.email?.trim() || null,
      calle:      form.calle?.trim() || null,
      numero_ext: form.numeroExt?.trim() || null,
      numero_int: form.numeroInt?.trim() || null,
      direccion:  [form.calle?.trim(), form.numeroExt?.trim(), form.numeroInt?.trim() ? `Int. ${form.numeroInt.trim()}` : null].filter(Boolean).join(" ") || null,
      colonia:    form.colonia?.trim() || null,
      ciudad:     form.municipio?.trim() || null,
      estado:     form.estado || null,
      cp:         form.cp?.trim() || null,
      creado_por: creadoPor,
    })
    .select("id, nombre, apellido, rfc, telefono, email, activo")
    .single();
  if (error) throw error;
  return data;
}

export async function actualizarNombreCliente(id, nombre, apellido) {
  const { error } = await supabase
    .from("clientes")
    .update({
      nombre:   nombre.toUpperCase().trim(),
      apellido: apellido?.toUpperCase().trim() || null,
    })
    .eq("id", id);
  if (error) throw error;
}

export async function actualizarCliente(id, form) {
  const { data, error } = await supabase
    .from("clientes")
    .update({
      nombre:     form.nombre.toUpperCase().trim(),
      apellido:   [form.apellido1, form.apellido2].filter(Boolean).map(s => s.toUpperCase().trim()).join(" ") || null,
      rfc:        form.rfc.toUpperCase().trim(),
      curp:       form.curp?.toUpperCase().trim() || null,
      telefono:   form.telefono?.trim() || null,
      email:      form.email?.trim() || null,
      calle:      form.calle?.trim() || null,
      numero_ext: form.numeroExt?.trim() || null,
      numero_int: form.numeroInt?.trim() || null,
      direccion:  [form.calle?.trim(), form.numeroExt?.trim(), form.numeroInt?.trim() ? `Int. ${form.numeroInt.trim()}` : null].filter(Boolean).join(" ") || null,
      colonia:    form.colonia?.trim() || null,
      ciudad:     form.municipio?.trim() || null,
      estado:     form.estado || null,
      cp:         form.cp?.trim() || null,
    })
    .eq("id", id)
    .select("id, nombre, apellido, rfc, telefono, email, activo")
    .single();
  if (error) throw error;
  return data;
}

// Actualización rápida de datos de contacto/identificación (modal de
// verificación al renovar). Solo manda los campos recibidos; vacío → null.
export async function actualizarDatosContactoCliente(id, campos) {
  const limpiar = (v, mayus) => {
    const s = (v ?? "").trim();
    if (!s) return null;
    return mayus ? s.toUpperCase() : s;
  };
  const update = {};
  if ("rfc" in campos)      update.rfc      = limpiar(campos.rfc, true);
  if ("curp" in campos)     update.curp     = limpiar(campos.curp, true);
  if ("telefono" in campos) update.telefono = limpiar(campos.telefono, false);
  if (!Object.keys(update).length) return null;
  const { data, error } = await supabase
    .from("clientes")
    .update(update)
    .eq("id", id)
    .select("id, rfc, curp, telefono")
    .single();
  if (error) throw error;
  return data;
}

// ── Conductor habitual (endoso A) ─────────────────────────────
// El conductor es un cliente normal (tabla clientes). En la póliza se
// guarda su id (conductor_id) y lo que imprime el PDF: nombre, sexo, edad.
export async function guardarConductorHabitual(polizaId, { clienteId, nombre, sexo, edad }) {
  if (!clienteId) throw new Error("Selecciona el conductor habitual");
  const { error } = await supabase
    .from("polizas")
    .update({
      conductor_id:       clienteId,
      conductor_habitual: (nombre || "").toUpperCase().trim() || null,
      conductor_sexo:     sexo || null,
      conductor_edad:     edad ? String(parseInt(edad, 10)) : null,
    })
    .eq("id", polizaId);
  if (error) throw error;
}

import { supabase } from "../supabaseClient";
import { traerTodoConError } from "../utils/supabasePaginado";

// tipo: "ASEGURADO" (al cotizar), "CONDUCTOR" o null (todos, pantalla Clientes).
export async function fetchClientes({ tipo = null } = {}) {
  const { data, error } = await traerTodoConError(() => {
    let q = supabase
      .from("clientes")
      .select("id, nombre, apellido, rfc, curp, telefono, email, direccion, calle, numero_ext, numero_int, colonia, ciudad, estado, cp, activo, tipo, sexo, polizas(id)")
      .order("nombre");
    if (tipo) q = q.eq("tipo", tipo);
    return q;
  });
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

// ── Conductor habitual ────────────────────────────────────────
// El conductor habitual se guarda en clientes con tipo = 'CONDUCTOR'
// (no aparece al cotizar ni en el conteo de asegurados). Si ya existe un
// conductor con el mismo nombre completo se reutiliza ese registro.
export async function guardarConductorHabitual(polizaId, datos, creadoPor) {
  const nombre   = (datos.nombre || "").toUpperCase().trim();
  const apellido = [datos.apellido1, datos.apellido2]
    .map((s) => (s || "").toUpperCase().trim()).filter(Boolean).join(" ") || null;
  const sexo = datos.sexo || null;
  const edad = datos.edad ? String(parseInt(datos.edad, 10)) : null;
  if (!nombre) throw new Error("Falta el nombre del conductor");

  let q = supabase.from("clientes").select("id").eq("tipo", "CONDUCTOR").eq("nombre", nombre);
  q = apellido ? q.eq("apellido", apellido) : q.is("apellido", null);
  const { data: existentes, error: errBus } = await q.limit(1);
  if (errBus) throw errBus;

  let conductorId = existentes?.[0]?.id ?? null;
  if (conductorId) {
    const { error } = await supabase.from("clientes").update({ sexo }).eq("id", conductorId);
    if (error) throw error;
  } else {
    const { data, error } = await supabase
      .from("clientes")
      .insert({ nombre, apellido, sexo, tipo: "CONDUCTOR", creado_por: creadoPor || null })
      .select("id")
      .single();
    if (error) throw error;
    conductorId = data.id;
  }

  const { error: errPol } = await supabase
    .from("polizas")
    .update({
      conductor_id:       conductorId,
      conductor_habitual: [nombre, apellido].filter(Boolean).join(" "),
      conductor_sexo:     sexo,
      conductor_edad:     edad,
    })
    .eq("id", polizaId);
  if (errPol) throw errPol;
  return conductorId;
}

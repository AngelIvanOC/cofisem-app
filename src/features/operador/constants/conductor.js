// Helpers del conductor habitual (endoso A de operador y admin).
// El conductor es un cliente normal de la tabla clientes; sexo y edad
// se guardan en la póliza (conductor_sexo, conductor_edad).
export const CONDUCTOR_VACIO = {
  condClienteId: null,
  condNombre: "",
  condSexo: "",
  condEdad: "",
};

export const conductorValido = (f) =>
  !!f.condClienteId &&
  !!f.condSexo &&
  Number(f.condEdad) >= 18 &&
  Number(f.condEdad) <= 99;

export const nombreConductor = (f) => (f.condNombre || "").toUpperCase().trim();

export const datosConductor = (f) => ({
  clienteId: f.condClienteId,
  nombre: f.condNombre,
  sexo: f.condSexo,
  edad: f.condEdad,
});

// Etiqueta corta de los botones de tipo de endoso ("Cambio de placas" →
// "Cmb. placas", "Agregar concesionario" → "Agr. concesionario"). El valor
// interno del tipo no cambia.
export const etiquetaEndoso = (t) =>
  t.replace(/^Cambio de /, "Cmb. ").replace(/^Agregar /, "Agr. ");

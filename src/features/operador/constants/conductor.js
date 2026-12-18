// Helpers del conductor habitual (endoso A de operador y admin).
// Son solo 3 datos de texto en la póliza: nombre, sexo y edad.
export const CONDUCTOR_VACIO = {
  condNombre: "",
  condSexo: "",
  condEdad: "",
};

export const conductorValido = (f) =>
  !!f.condNombre.trim() &&
  !!f.condSexo &&
  Number(f.condEdad) >= 18 &&
  Number(f.condEdad) <= 99;

export const nombreConductor = (f) =>
  (f.condNombre || "").toUpperCase().replace(/\s+/g, " ").trim();

export const datosConductor = (f) => ({
  nombre: nombreConductor(f),
  sexo: f.condSexo,
  edad: f.condEdad,
});

// Etiqueta corta de los botones de tipo de endoso ("Cambio de placas" →
// "Cmb. placas", "Agregar concesionario" → "Agr. concesionario"). El valor
// interno del tipo no cambia.
export const etiquetaEndoso = (t) =>
  t.replace(/^Cambio de /, "Cmb. ").replace(/^Agregar /, "Agr. ");

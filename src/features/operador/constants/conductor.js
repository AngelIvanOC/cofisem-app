// Helpers del conductor habitual (endoso A de operador y admin).
// form: { condNombre, condApellido1, condApellido2, condSexo, condEdad }
export const CONDUCTOR_VACIO = {
  condNombre: "",
  condApellido1: "",
  condApellido2: "",
  condSexo: "",
  condEdad: "",
};

export const conductorValido = (f) =>
  f.condNombre.trim() &&
  f.condApellido1.trim() &&
  f.condSexo &&
  Number(f.condEdad) >= 18 &&
  Number(f.condEdad) <= 99;

export const nombreConductor = (f) =>
  [f.condNombre, f.condApellido1, f.condApellido2]
    .map((s) => (s || "").toUpperCase().trim())
    .filter(Boolean)
    .join(" ");

export const datosConductor = (f) => ({
  nombre: f.condNombre,
  apellido1: f.condApellido1,
  apellido2: f.condApellido2,
  sexo: f.condSexo,
  edad: f.condEdad,
});

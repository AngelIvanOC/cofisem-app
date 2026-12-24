// Línea informativa debajo del número de póliza al generar o corregir una
// inspección: ya existe (y de quién es), es nueva, o no aplica.
import { ESTATUS } from "../../services/inspecciones";
import { oficinaCorta } from "./utils";

const quien = (p) => [p.asegurado_nombre, oficinaCorta(p.oficina)].filter(Boolean).join(" · ");

export default function AvisoPoliza({ busqueda, clase, inspeccionId = null, onElegir, llena = true }) {
  const { estado } = busqueda;
  if (estado === "vacio" || estado === "corto")
    return llena ? "Si la póliza ya está registrada, sus datos se llenan solos." : "Escribe el número completo.";
  if (estado === "error")
    return "No se pudo revisar si ya existe. Puedes continuar: se enlaza al guardar.";
  if (!clase) return null;

  const aseg = clase.poliza?.aseguradora;
  const otras = busqueda.inspecciones.filter(
    (i) => i.id !== inspeccionId && i.coincide === "numero" && (!aseg || i.aseguradora === aseg),
  );
  return (
    <>
      {clase.caso === "existe" && (
        <span>
          <b>{clase.poliza.cancelada ? "Ya registrada, pero está cancelada" : "Ya registrada"}</b> · {aseg}
          {quien(clase.poliza) && ` · ${quien(clase.poliza)}`}
          {llena && ". Datos llenados, revísalos."}
        </span>
      )}
      {clase.caso === "nueva" && (
        <span>
          <b>Póliza nueva</b>, no está registrada. Se enlazará sola cuando la registren con este número.
        </span>
      )}
      {clase.caso === "no_aplica" && (
        <span>
          <b>Ese número es de {clase.poliza.aseguradora}</b>
          {clase.poliza.ramo === "OTROS" ? " (otro ramo, sin vehículo)" : ""}
          {quien(clase.poliza) && ` · ${quien(clase.poliza)}`}. Esa póliza no usa esta inspección.
        </span>
      )}
      {clase.caso === "varias" && (
        <span className="flex flex-wrap items-center gap-1.5">
          <b>Ese número ya existe en:</b>
          {clase.validas.map((p) =>
            onElegir ? (
              <button
                key={p.id}
                type="button"
                onClick={() => onElegir(p)}
                className="px-2 py-0.5 rounded-md border border-amber-300 bg-white font-semibold hover:bg-amber-50"
              >
                {p.aseguradora}
                {p.asegurado_nombre && ` · ${p.asegurado_nombre}`}
              </button>
            ) : (
              <span key={p.id} className="font-semibold">{p.aseguradora}</span>
            ),
          )}
        </span>
      )}
      {otras.length > 0 && (
        <span className="block text-amber-700">
          Ya tiene {otras.length === 1 ? "la inspección" : "inspecciones"}{" "}
          {otras.map((i) => `${i.ticket} (${(ESTATUS[i.estatus]?.label ?? i.estatus).toLowerCase()})`).join(", ")}.
        </span>
      )}
    </>
  );
}

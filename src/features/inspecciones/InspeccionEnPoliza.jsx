// Avisos de la inspección dentro del registro de la póliza (Nueva póliza y
// Completar/Editar). Siempre es informativo: el enlace lo hace la BD.
import { ESTATUS, permiteInspeccion } from "../../services/inspecciones";
import { verDocumento } from "../../services/documentacionPoliza";
import { oficinaCorta } from "./utils";

const avance = (i) =>
  i.estatus === "inspeccionado"
    ? i.informe_path
      ? "completa"
      : "completa, preparando el PDF"
    : `${(ESTATUS[i.estatus]?.label ?? i.estatus).toLowerCase()}, ${i.fotos_tomadas} de ${i.fotos_requeridas} fotos`;

// Debajo de "No. Póliza" en Nueva póliza.
export function AvisoNuevaPoliza({ insp, yaRegistrada, aseguradora, llenado }) {
  const { busqueda, enlazadas } = insp;
  if (yaRegistrada)
    return (
      <span>
        <b>Ya está registrada</b> · {[yaRegistrada.aseguradora, yaRegistrada.asegurado_nombre, oficinaCorta(yaRegistrada.oficina)].filter(Boolean).join(" · ")}.
        Sus cuotas se cobran desde Pagos.
      </span>
    );
  if (busqueda.estado !== "lista") return null;
  if (enlazadas.length)
    return (
      <span>
        <b>Póliza nueva con inspección</b> {enlazadas[0].ticket}
        {llenado && ". Se llenaron sus datos, revisa nombre y apellidos."}
      </span>
    );
  return (
    <span>
      <b>Póliza nueva</b>
      {aseguradora && permiteInspeccion(aseguradora) && ", sin inspección todavía"}
    </span>
  );
}

// Dentro de "Fotos del vehículo".
export function InspeccionEnPoliza({ inspecciones, otroNumero }) {
  if (!inspecciones.length && !otroNumero.length) return null;
  return (
    <div className="mt-2 pt-2 border-t border-gray-200 space-y-1 text-[11px]">
      {inspecciones.map((i) => (
        <div key={i.id} className="flex items-center justify-between gap-2">
          <span className={i.informe_path ? "text-emerald-700" : "text-blue-700"}>
            <b>Inspección {i.ticket}</b> · {avance(i)}
            {!i.informe_path && i.estatus !== "inspeccionado" && ". El PDF se agrega solo al terminar."}
          </span>
          {i.informe_path && (
            <button
              type="button"
              onClick={() => verDocumento(i.informe_path)}
              className="font-bold text-[#1447e6] hover:underline whitespace-nowrap"
            >
              Ver PDF
            </button>
          )}
        </div>
      ))}
      {otroNumero.map((i) => (
        <p key={i.id} className="text-amber-700">
          La inspección {i.ticket} tiene esta misma serie, pero con la póliza <b className="font-mono">{i.poliza_numero}</b>. Si es la misma, corrige el número en Inspecciones.
        </p>
      ))}
    </div>
  );
}

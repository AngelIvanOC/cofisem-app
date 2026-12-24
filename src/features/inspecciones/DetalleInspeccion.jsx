import { useState } from "react";
import { X } from "lucide-react";
import { fmtFechaHora } from "../../services/inspecciones";
import { BadgeEstatus, Avance } from "./shared";
import { nombreAgente, nombreOficina, TIPO_LABEL } from "./utils";
import GaleriaFotos from "./GaleriaFotos";
import AccionesInspeccion from "./AccionesInspeccion";
import EditarPoliza from "./EditarPoliza";

function Dato({ label, children }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] text-gray-400 uppercase tracking-wide">{label}</p>
      <div className="text-sm text-gray-800 font-medium break-words">{children || "—"}</div>
    </div>
  );
}

function Bloque({ titulo, children }) {
  return (
    <div className="rounded-2xl border border-gray-100 p-4">
      <p className="text-xs font-bold text-[#1447e6] mb-3">{titulo}</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">{children}</div>
    </div>
  );
}

export default function DetalleInspeccion({ inspeccion: i, onClose, onCambio, puedeGestionar, puedeAsignar }) {
  const [editando, setEditando] = useState(false);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 sm:p-4" onClick={onClose}>
      <div
        className="bg-white w-full sm:max-w-3xl rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[94vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#1447e6] flex items-center gap-2">
              Inspección <span className="font-mono">{i.ticket}</span> <BadgeEstatus estatus={i.estatus} />
            </p>
            <p className="text-xs text-gray-400 mt-0.5 truncate">
              {i.cliente_nombre} · {i.aseguradoras?.nombre}
            </p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center text-gray-400 shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          {puedeGestionar && (
            <AccionesInspeccion inspeccion={i} onCambio={onCambio} variante="barra" />
          )}

          <Bloque titulo="Datos de la inspección">
            <Dato label="Ticket"><span className="font-mono">{i.ticket}</span></Dato>
            <Dato label="Aseguradora">{i.aseguradoras?.nombre}</Dato>
            <Dato label="Tipo">{TIPO_LABEL[i.tipo_vehiculo]}</Dato>
            <Dato label="Número de serie"><span className="font-mono">{i.serie}</span></Dato>
            <Dato label="Póliza">
              {i.poliza_numero ? <span className="font-mono">{i.poliza_numero}</span> : <span className="text-amber-700">Sin póliza</span>}
              {puedeAsignar && i.estatus !== "cancelado" && (
                <button onClick={() => setEditando((v) => !v)} className="ml-2 text-[11px] font-bold text-[#1447e6] hover:underline">
                  {i.poliza_numero ? "Cambiar" : "Asignar"}
                </button>
              )}
              {i.poliza_numero && (
                <p className={`text-[11px] ${i.poliza_cofisem_id ? "text-emerald-700" : "text-blue-700"}`}>
                  {i.poliza_cofisem_id
                    ? i.informe_path
                      ? "Enlazada · PDF en su respaldo"
                      : "Enlazada · el PDF se agrega al terminar"
                    : "Se enlazará al registrarla"}
                </p>
              )}
            </Dato>
            <Dato label="Vehículo">{i.vehiculo_descripcion}</Dato>
            <Dato label="Registro">{fmtFechaHora(i.creado_en)}</Dato>
            <Dato label="Vigencia">{fmtFechaHora(i.expira_en)}</Dato>
            <Dato label="Avance"><Avance tomadas={i.fotos_tomadas} requeridas={i.fotos_requeridas} /></Dato>
            <Dato label="Inicio del cliente">{i.iniciado_en && fmtFechaHora(i.iniciado_en)}</Dato>
            <Dato label="Completada">{i.completado_en && fmtFechaHora(i.completado_en)}</Dato>
            <Dato label="Último acceso">{i.ultimo_acceso_en && fmtFechaHora(i.ultimo_acceso_en)}</Dato>
            {i.cancelado_en && <Dato label="Cancelada">{fmtFechaHora(i.cancelado_en)}</Dato>}
            <Dato label="Correo enviado">{i.correo_enviado_en ? fmtFechaHora(i.correo_enviado_en) : "No"}</Dato>
            <Dato label="Daños">Sin revisión automática</Dato>
          </Bloque>

          {editando && (
            <EditarPoliza
              key={i.id}
              inspeccion={i}
              onCerrar={() => setEditando(false)}
              onGuardada={() => {
                setEditando(false);
                onCambio?.();
              }}
            />
          )}

          <Bloque titulo="Asegurado">
            <Dato label="Nombre">{i.cliente_nombre}</Dato>
            <Dato label="Correo">{i.cliente_email}</Dato>
            <Dato label="Teléfono">{i.cliente_telefono}</Dato>
          </Bloque>

          <Bloque titulo="Agente">
            <Dato label="Nombre">{nombreAgente(i)}</Dato>
            <Dato label="Correo">{i.agente?.email}</Dato>
            <Dato label="Oficina">{nombreOficina(i)}</Dato>
          </Bloque>

          <div className="rounded-2xl border border-gray-100 p-4">
            <GaleriaFotos inspeccion={i} version={i.fotos_tomadas} />
          </div>
        </div>
      </div>
    </div>
  );
}

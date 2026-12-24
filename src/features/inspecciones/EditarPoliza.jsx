// Asignar o corregir el número de póliza de una inspección ya generada. La BD
// la vuelve a enlazar y mueve el PDF de respaldo.
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { asignarPolizaInspeccion, MIN_NUMERO_POLIZA, normPoliza } from "../../services/inspecciones";
import CampoPoliza from "./CampoPoliza";
import AvisoPoliza from "./AvisoPoliza";
import { usePoliza } from "./usePoliza";
import { clasificarPoliza, tonoPoliza } from "./utils";

export default function EditarPoliza({ inspeccion: i, onCerrar, onGuardada }) {
  const [numero, setNumero] = useState(i.poliza_numero ?? "");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const busqueda = usePoliza({ numero });
  const clase = busqueda.estado === "lista" ? clasificarPoliza(busqueda.polizas, i.aseguradora_id) : null;
  const buscando = busqueda.estado === "buscando";
  const valido =
    normPoliza(numero).length >= MIN_NUMERO_POLIZA && !buscando && numero.trim() !== (i.poliza_numero ?? "");

  async function guardar(e) {
    e.preventDefault();
    if (!valido || guardando) return;
    setGuardando(true);
    setError(null);
    try {
      await asignarPolizaInspeccion(i.id, numero);
      onGuardada();
    } catch (err) {
      setError(err.message);
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="rounded-2xl border border-[#1447e6]/20 bg-[#1447e6]/[0.02] p-4">
      <label htmlFor="editar-poliza" className="block text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-1">
        Número de póliza ({i.aseguradoras?.nombre})
      </label>
      <div className="flex flex-col sm:flex-row sm:items-start gap-2">
        <div className="flex-1 min-w-0">
          <CampoPoliza
            id="editar-poliza"
            autoFocus
            value={numero}
            onChange={setNumero}
            tono={tonoPoliza(busqueda, clase)}
            buscando={buscando}
            className="font-mono"
          >
            <AvisoPoliza busqueda={busqueda} clase={clase} inspeccionId={i.id} llena={false} />
          </CampoPoliza>
          {clase?.caso === "varias" && (
            <p className="text-[11px] text-amber-700">
              Esta inspección es de {i.aseguradoras?.nombre}: no se enlazará a esa póliza.
            </p>
          )}
          {error && <p className="text-[11px] text-red-600 mt-1">{error}</p>}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onCerrar} className="flex-1 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-600 hover:bg-gray-50">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!valido || guardando}
            className="flex-1 px-4 py-2 rounded-xl bg-[#1447e6] text-white text-xs font-bold hover:bg-[#1039b8] disabled:opacity-40 flex items-center justify-center gap-1.5"
          >
            {guardando && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Guardar
          </button>
        </div>
      </div>
    </form>
  );
}

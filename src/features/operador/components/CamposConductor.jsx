// Conductor habitual para el endoso A (operador y admin): select de clientes
// + botón "+" que abre el mismo modal de alta de asegurado de la emisión,
// con sexo y edad. Helpers en ../constants/conductor.js
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import SelectTypeahead from "../../../components/SelectTypeahead";
import { fetchClientes } from "../../../services/clientes";
import ModalNuevoAsegurado from "./ModalNuevoAsegurado";

const lblCls = "block text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1.5";
const nombreDe = (c) => `${c.nombre} ${c.apellido || ""}`.trim();

export default function CamposConductor({ form, set, inpCls, actual, usuarioId }) {
  const [clientes, setClientes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [modal, setModal] = useState(false);

  useEffect(() => {
    fetchClientes()
      .then(setClientes)
      .catch((e) => console.error(e))
      .finally(() => setCargando(false));
  }, []);

  const elegir = (id) => {
    const c = clientes.find((x) => x.id === id);
    set("condClienteId", id);
    set("condNombre", c ? nombreDe(c) : "");
  };

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-baseline justify-between gap-2 mb-1.5">
          <label className="text-[11px] font-bold text-gray-400 uppercase tracking-wide">
            Conductor habitual <span className="text-red-400">*</span>
          </label>
          {actual && <p className="text-[10px] text-gray-400 truncate">Actual: {actual}</p>}
        </div>
        <div className="flex gap-2">
          <div className="flex-1 min-w-0">
          <SelectTypeahead
            value={form.condClienteId ?? ""}
            onChange={(e) => elegir(e.target.value ? Number(e.target.value) : null)}
            disabled={cargando}
            flotante
            className={inpCls + " flex-1"}
          >
            <option value="">{cargando ? "Cargando..." : "Selecciona un conductor"}</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {nombreDe(c)}{c.rfc ? ` — ${c.rfc}` : ""}
              </option>
            ))}
          </SelectTypeahead>
          </div>
          <button
            type="button"
            onClick={() => setModal(true)}
            className="shrink-0 w-10 h-10 rounded-xl bg-[#13193a] hover:bg-[#1e2a50] text-white flex items-center justify-center transition-all"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={lblCls}>
            Sexo <span className="text-red-400">*</span>
          </label>
          <select value={form.condSexo} onChange={(e) => set("condSexo", e.target.value)} className={inpCls}>
            <option value="">Selecciona</option>
            <option value="M">MASCULINO</option>
            <option value="F">FEMENINO</option>
          </select>
        </div>
        <div>
          <label className={lblCls}>
            Edad <span className="text-red-400">*</span>
          </label>
          <input
            type="number"
            min={18}
            max={99}
            value={form.condEdad}
            onChange={(e) => set("condEdad", e.target.value.replace(/\D/g, "").slice(0, 2))}
            className={inpCls}
          />
        </div>
      </div>

      {modal && (
        <ModalNuevoAsegurado
          conductor
          usuarioId={usuarioId}
          onClose={() => setModal(false)}
          onGuardar={(c) => {
            setClientes((prev) => [...prev, c].sort((a, b) => nombreDe(a).localeCompare(nombreDe(b))));
            set("condClienteId", c.id);
            set("condNombre", nombreDe(c));
            set("condSexo", c.sexo || "");
            set("condEdad", c.edad || "");
            setModal(false);
          }}
        />
      )}
    </div>
  );
}

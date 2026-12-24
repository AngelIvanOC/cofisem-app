import { ESTATUS } from "../../services/inspecciones";

export function BadgeEstatus({ estatus }) {
  const e = ESTATUS[estatus] ?? { label: estatus, cls: "bg-gray-100 text-gray-600 border-gray-200" };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-bold whitespace-nowrap ${e.cls}`}>
      {e.label}
    </span>
  );
}

export function Avance({ tomadas = 0, requeridas = 0 }) {
  const pct = requeridas ? Math.min(100, Math.round((tomadas / requeridas) * 100)) : 0;
  return (
    <div className="flex items-center gap-2 min-w-[90px]">
      <div className="flex-1 h-1.5 rounded-full bg-gray-100 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${pct === 100 ? "bg-emerald-500" : "bg-[#1447e6]"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-[11px] text-gray-500 tabular-nums whitespace-nowrap">
        {tomadas} de {requeridas}
      </span>
    </div>
  );
}

// Verde: enlazada a una póliza registrada. Gris: tiene número, pero la póliza
// aún no se registra.
export function NumPoliza({ i }) {
  if (!i.poliza_numero) return <span className="text-amber-700 font-semibold">Sin póliza</span>;
  return (
    <span
      title={i.poliza_cofisem_id ? "Enlazada a la póliza" : "La póliza aún no se registra"}
      className={`font-mono ${i.poliza_cofisem_id ? "text-emerald-700" : "text-gray-500"}`}
    >
      {i.poliza_numero}
    </span>
  );
}

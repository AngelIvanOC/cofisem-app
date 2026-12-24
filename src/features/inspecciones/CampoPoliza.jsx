// Número de póliza con aviso en vivo: ícono a la derecha y una línea
// abajo que dice si ya existe o es nueva. El campo se ve igual que los demás;
// solo el error lo pinta de rojo, como en el resto del sistema.
import { AlertCircle, CheckCircle2, Loader2, PlusCircle } from "lucide-react";

const TONO = {
  neutro: { borde: "border-gray-200", texto: "text-gray-400" },
  ok: { borde: "border-gray-200", texto: "text-emerald-700", Icono: CheckCircle2 },
  nueva: { borde: "border-gray-200", texto: "text-blue-700", Icono: PlusCircle },
  aviso: { borde: "border-gray-200", texto: "text-amber-700", Icono: AlertCircle },
  error: { borde: "border-red-300 ring-2 ring-red-100", texto: "text-red-600", Icono: AlertCircle },
};

export default function CampoPoliza({ value, onChange, tono = "neutro", buscando = false, children, className, ...props }) {
  const t = TONO[tono] ?? TONO.neutro;
  const Icono = t.Icono;
  return (
    <div>
      <div className="relative">
        <input
          {...props}
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          autoComplete="off"
          className={`w-full pl-3 pr-9 py-2 rounded-xl border bg-white text-sm text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-[#1447e6]/15 focus:border-[#1447e6] transition-all disabled:bg-gray-50 disabled:text-gray-400 ${className ?? ""} ${t.borde}`}
        />
        <span className={`absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none ${t.texto}`}>
          {buscando ? (
            <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
          ) : (
            Icono && <Icono className="w-4 h-4" />
          )}
        </span>
      </div>
      <div aria-live="polite" className={`text-[11px] leading-snug mt-1 ${t.texto}`}>
        {buscando ? <span className="text-gray-400">Buscando la póliza…</span> : children}
      </div>
    </div>
  );
}

// Mapa del vehículo visto desde arriba: un botón por ángulo que se
// marca en verde al completarse.
import { Camera, Check } from "lucide-react";
import { labelAngulo } from "./angulos";

// Posición (en %) de cada botón alrededor del vehículo (frente arriba).
// Esquema de 6 fotos: frente, atrás y dos por lado (mitad delantera y trasera).
const POS = {
  frontal: { left: 50, top: 4 },
  lateral_izq_del: { left: 10, top: 32 },
  lateral_izq_tras: { left: 10, top: 68 },
  lateral_der_del: { left: 90, top: 32 },
  lateral_der_tras: { left: 90, top: 68 },
  trasera: { left: 50, top: 96 },
  lateral_izq: { left: 8, top: 50 },
  lateral_der: { left: 92, top: 50 },
  // Ángulos anteriores (inspecciones creadas antes del cambio).
  tres_cuartos_del_izq: { left: 12, top: 14 },
  parabrisas: { left: 50, top: 30 },
  medallon: { left: 50, top: 70 },
  tres_cuartos_tras_der: { left: 88, top: 86 },
};

function AutoArriba({ moto }) {
  if (moto) {
    return (
      <svg viewBox="0 0 120 300" className="h-full" aria-hidden="true">
        <g fill="none" stroke="#13193a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity=".85">
          <rect x="50" y="18" width="20" height="54" rx="10" />
          <rect x="50" y="228" width="20" height="54" rx="10" />
          <path d="M20 86 L100 86" />
          <path d="M42 90 Q60 80 78 90 L74 210 Q60 220 46 210 Z" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 160 300" className="h-full" aria-hidden="true">
      <g fill="none" stroke="#13193a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity=".85">
        <path d="M40 30 Q80 6 120 30 L132 110 L132 250 Q130 286 80 290 Q30 286 28 250 L28 110 Z" />
        <path d="M42 96 Q80 80 118 96 L112 128 Q80 120 48 128 Z" />
        <path d="M48 214 Q80 222 112 214 L116 240 Q80 252 44 240 Z" />
        <path d="M48 128 L48 214 M112 128 L112 214" opacity=".5" />
        <rect x="16" y="58" width="12" height="34" rx="4" />
        <rect x="132" y="58" width="12" height="34" rx="4" />
        <rect x="16" y="206" width="12" height="34" rx="4" />
        <rect x="132" y="206" width="12" height="34" rx="4" />
      </g>
    </svg>
  );
}

function Boton({ a, flotante, tomadas, onElegir }) {
  const ok = tomadas.has(a);
  return (
    <button
      onClick={() => onElegir(a)}
      style={flotante ? { left: `${POS[a].left}%`, top: `${POS[a].top}%` } : undefined}
      className={`${flotante ? "absolute -translate-x-1/2 -translate-y-1/2" : ""} flex flex-col items-center gap-1 group`}
    >
      <span
        className={`w-12 h-12 rounded-full flex items-center justify-center shadow-md border-2 transition-colors ${
          ok ? "bg-emerald-500 border-emerald-500 text-white" : "bg-white border-[#13193a] text-[#13193a] group-active:bg-[#13193a] group-active:text-white"
        }`}
      >
        {ok ? <Check className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
      </span>
      <span className="text-[10px] font-semibold text-gray-600 leading-tight max-w-[84px] text-center">{labelAngulo(a)}</span>
    </button>
  );
}


export default function MapaVehiculo({ tipo, angulos, tomadas, onElegir }) {
  const exteriores = angulos.filter((a) => POS[a]);
  const otros = angulos.filter((a) => !POS[a]);

  return (
    <div className="space-y-6">
      <div className="relative mx-auto w-full max-w-[320px] aspect-[3/4]">
        <div className="absolute inset-x-0 top-[12%] bottom-[12%] flex items-center justify-center">
          <AutoArriba moto={tipo === "moto"} />
        </div>
        {exteriores.map((a) => (
          <Boton key={a} a={a} flotante tomadas={tomadas} onElegir={onElegir} />
        ))}
      </div>
      {otros.length > 0 && (
        <div>
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wide text-center mb-3">Interior y documentos</p>
          <div className="flex justify-center gap-10">
            {otros.map((a) => (
              <Boton key={a} a={a} tomadas={tomadas} onElegir={onElegir} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Permisos que necesita la alarma y botón para probarla.
import { useState } from "react";
import { PanelHeader } from "../../src/features/ajustador/shared";
import { Guardia, requisitos } from "./guardia";

const ESPERA_PRUEBA = 6000;

const leerConfirmados = () => JSON.parse(localStorage.getItem("cofisem_alarma_confirmados") ?? "[]");

export default function PanelAlarma({ estado, activa, onRevisar, onCerrar }) {
  const [confirmados, setConfirmados] = useState(leerConfirmados);
  const [probando, setProbando] = useState(false);

  const activar = async (r) => {
    if (r.id === "notificaciones") await Guardia.pedirNotificaciones();
    else await Guardia.abrirAjuste({ cual: r.id });
    if (r.listo === null) {
      const nuevos = [...new Set([...confirmados, r.id])];
      localStorage.setItem("cofisem_alarma_confirmados", JSON.stringify(nuevos));
      setConfirmados(nuevos);
    }
    onRevisar();
  };

  const probar = async () => {
    setProbando(true);
    await Guardia.probarAlarma({ espera: ESPERA_PRUEBA });
    setTimeout(() => setProbando(false), ESPERA_PRUEBA);
  };

  return (
    <div className="fixed inset-0 z-40 bg-white flex flex-col">
      <PanelHeader
        titulo="Alarma de siniestros"
        subtitulo={activa ? "Activa en este celular" : "Sin conexión con el servidor"}
        onVolver={onCerrar}
      />
      <div className="flex-1 overflow-y-auto min-h-0 px-4">
        <div className="divide-y divide-gray-100">
          {requisitos(estado).map((r) => {
            const revisado = r.listo === null && confirmados.includes(r.id);
            return (
              <div key={r.id} className="flex items-center gap-3 py-3.5">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[#13193a]">{r.titulo}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{r.texto}</p>
                </div>
                {r.listo ? (
                  <span className="text-xs font-bold text-emerald-700 shrink-0">Listo</span>
                ) : (
                  <button
                    onClick={() => activar(r)}
                    className={`shrink-0 px-4 py-2 rounded-xl text-xs font-bold ${revisado ? "border border-gray-200 text-gray-600" : "bg-[#13193a] text-white"}`}
                  >
                    {revisado ? "Revisar" : "Activar"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="shrink-0 px-4 py-4 border-t border-gray-100">
        <button onClick={probar} disabled={probando} className="w-full py-3.5 rounded-2xl bg-[#13193a] text-white font-bold text-sm disabled:opacity-60">
          {probando ? "Bloquea el celular, sonará en unos segundos" : "Probar alarma"}
        </button>
        <p className="text-[11px] text-gray-400 text-center mt-2">Versión {estado.version}</p>
      </div>
    </div>
  );
}

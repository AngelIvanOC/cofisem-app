import { useState, useEffect } from "react";

// Fecha y hora del momento, solo informativa: no se guarda. La hora que
// se registra en el siniestro se toma al abrir el formulario (paso 2).
export default function FechaHoraActual() {
  const [ahora, setAhora] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const fecha = ahora.toLocaleDateString("es-MX", {
    day: "2-digit", month: "2-digit", year: "numeric",
  });
  const hora = ahora.toLocaleTimeString("es-MX", {
    hour: "2-digit", minute: "2-digit", hour12: true,
  });

  return (
    <div className="text-right shrink-0">
      <p className="text-[11px] text-gray-400">Fecha y hora</p>
      <p className="text-xs font-bold text-[#13193a] mt-0.5 whitespace-nowrap">
        {fecha} <span className="hidden sm:inline">·</span>
        <br className="sm:hidden" /> {hora}
      </p>
    </div>
  );
}

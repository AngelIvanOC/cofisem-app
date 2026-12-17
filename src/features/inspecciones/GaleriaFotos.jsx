import { useEffect, useState } from "react";
import { Loader2, MapPin, Download, X, ChevronLeft, ChevronRight, ImageOff, FileText } from "lucide-react";
import { fetchFotosInspeccion, fmtFechaHora } from "../../services/inspecciones";
import { ordenFotos, labelAngulo } from "../autoinspeccion/angulos";

export default function GaleriaFotos({ inspeccion, version = 0 }) {
  const [fotos, setFotos] = useState(null);
  const [error, setError] = useState(null);
  const [abierta, setAbierta] = useState(null);
  const [generando, setGenerando] = useState(false);

  async function informe() {
    setGenerando(true);
    try {
      const { descargarInformePDF } = await import("../../services/inspeccionPDF");
      await descargarInformePDF(inspeccion, fotos ?? []);
    } catch (e) {
      setError(`No se pudo generar el PDF: ${e.message}`);
    } finally {
      setGenerando(false);
    }
  }

  useEffect(() => {
    let vivo = true;
    fetchFotosInspeccion(inspeccion.id)
      .then((f) => vivo && setFotos(f))
      .catch((e) => vivo && setError(e.message));
    return () => {
      vivo = false;
    };
  }, [inspeccion.id, version]);

  const orden = ordenFotos(inspeccion.tipo_vehiculo, fotos ?? []);
  const porAngulo = Object.fromEntries((fotos ?? []).map((f) => [f.angulo, f]));
  const conFoto = orden.filter((a) => porAngulo[a]?.url);

  async function descargar(f) {
    const r = await fetch(f.url);
    const blob = await r.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${inspeccion.ticket}_${f.angulo}.jpg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function descargarTodas() {
    for (const a of conFoto) {
      await descargar(porAngulo[a]);
    }
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!fotos)
    return (
      <div className="flex items-center gap-2 text-gray-400 text-sm py-6 justify-center">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando fotos…
      </div>
    );

  const idx = abierta ? conFoto.indexOf(abierta) : -1;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">
          Fotografías ({conFoto.length} de {orden.length})
        </p>
        {conFoto.length > 0 && (
          <div className="flex gap-2">
          <button
            onClick={informe}
            disabled={generando}
            className="px-3 py-1.5 rounded-lg bg-[#1447e6] text-white hover:bg-[#1039b8] text-[11px] font-bold flex items-center gap-1.5 disabled:opacity-60"
          >
            {generando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />} Descargar PDF
          </button>
          <button
            onClick={descargarTodas}
            className="px-3 py-1.5 rounded-lg border border-[#1447e6]/20 text-[#1447e6] hover:bg-[#1447e6]/5 text-[11px] font-bold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Fotos
          </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {orden.map((a) => {
          const f = porAngulo[a];
          return (
            <div key={a} className="rounded-xl border border-gray-100 overflow-hidden bg-gray-50">
              {f?.url ? (
                <button onClick={() => setAbierta(a)} className="block w-full aspect-[4/3] bg-gray-200">
                  <img src={f.url} alt={labelAngulo(a)} className="w-full h-full object-cover" loading="lazy" />
                </button>
              ) : (
                <div className="w-full aspect-[4/3] flex flex-col items-center justify-center text-gray-300 gap-1">
                  <ImageOff className="w-6 h-6" />
                  <span className="text-[10px] font-semibold">Pendiente</span>
                </div>
              )}
              <div className="px-2.5 py-2">
                <p className="text-[11px] font-bold text-gray-700 truncate">{labelAngulo(a)}</p>
                {f && <p className="text-[10px] text-gray-400">{fmtFechaHora(f.tomada_en)}{f.intentos > 1 ? ` · ${f.intentos} intentos` : ""}</p>}
              </div>
            </div>
          );
        })}
      </div>

      {abierta && porAngulo[abierta] && (
        <Visor
          foto={porAngulo[abierta]}
          titulo={labelAngulo(abierta)}
          onClose={() => setAbierta(null)}
          onPrev={idx > 0 ? () => setAbierta(conFoto[idx - 1]) : null}
          onNext={idx < conFoto.length - 1 ? () => setAbierta(conFoto[idx + 1]) : null}
          onDescargar={() => descargar(porAngulo[abierta])}
        />
      )}
    </div>
  );
}

function Visor({ foto, titulo, onClose, onPrev, onNext, onDescargar }) {
  useEffect(() => {
    const h = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && onPrev) onPrev();
      if (e.key === "ArrowRight" && onNext) onNext();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose, onPrev, onNext]);

  const v = foto.validacion_cliente;
  return (
    <div className="fixed inset-0 z-[60] bg-black/90 flex flex-col" onClick={onClose}>
      <div className="flex items-center justify-between px-4 py-3 text-white" onClick={(e) => e.stopPropagation()}>
        <div>
          <p className="font-bold text-sm">{titulo}</p>
          <p className="text-[11px] text-white/60 flex items-center gap-2">
            {fmtFechaHora(foto.tomada_en)}
            {foto.latitud != null && (
              <a
                className="inline-flex items-center gap-1 underline"
                target="_blank"
                rel="noreferrer"
                href={`https://www.google.com/maps?q=${foto.latitud},${foto.longitud}`}
              >
                <MapPin className="w-3 h-3" /> Ubicación
              </a>
            )}
            {v?.brillo != null && <span>Luz {Math.round(v.brillo)} · Nitidez {Math.round(v.nitidez ?? 0)}</span>}
            {v?.ocr?.coincidencia != null && <span>VIN leído {Math.round(v.ocr.coincidencia * 100)}%</span>}
            {v?.ocr?.km != null && <span>Odómetro {v.ocr.km.toLocaleString("es-MX")} km</span>}
            {v?.forzada && <span className="text-amber-300">Aceptada con aviso ({v.problema})</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onDescargar} className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
            <Download className="w-4 h-4" />
          </button>
          <button onClick={onClose} className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="flex-1 flex items-center justify-center relative px-2 pb-4 min-h-0">
        {onPrev && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPrev();
            }}
            className="absolute left-3 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}
        <img src={foto.url} alt={titulo} className="max-w-full max-h-full object-contain" onClick={(e) => e.stopPropagation()} />
        {onNext && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            className="absolute right-3 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
}

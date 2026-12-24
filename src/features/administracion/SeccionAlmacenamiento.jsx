// ============================================================
// Configuración → Almacenamiento (solo ADMINISTRACION)
// Muestra el uso de Storage contra el límite del plan Free (1 GB) y
// recomprime los archivos pesados que ya están subidos (audios → Opus
// 32 kbps, fotos HEIF/PNG → WebP). Reemplaza cada archivo en el MISMO
// path, así la BD no cambia. Nada se borra: primero se descarga un ZIP
// con los originales y solo entonces se habilita el reemplazo. Cada
// reemplazo queda en la tabla storage_optimizaciones.
// SQL: src/supabase/almacenamiento.sql
// ============================================================
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "../../supabaseClient";
import { comprimirAudio, comprimirImagenWebp } from "../../services/compresion";

const LIMITE_BYTES = 1024 ** 3; // plan Free: 1 GB
const AHORRO_MINIMO = 0.9;      // solo se reemplaza si queda < 90 % del original

// Nombres que entiende cualquier usuario (en vez del nombre del bucket).
const NOMBRES = {
  "corte-documentacion":  "Documentos de pólizas",
  "siniestros-audio":     "Audios de siniestros",
  "siniestros-evidencia": "Fotos de siniestros",
  "corte-comprobantes":   "Comprobantes del corte",
  "pagos-comprobantes":   "Comprobantes de pagos",
  "siniestros-firmas":    "Firmas y croquis",
  "inspecciones":         "Fotos de autoinspección",
};

const mb = (b) => (b / 1024 ** 2).toFixed(1);

function descargarBlob(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function bajar(bucket, path) {
  const { data, error } = await supabase.storage.from(bucket).download(path);
  if (error) throw error;
  return data;
}

export default function SeccionAlmacenamiento() {
  const [uso, setUso] = useState([]);
  const [pendientes, setPendientes] = useState([]);
  const [historial, setHistorial] = useState({ archivos: 0, ahorro: 0 });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [respaldoListo, setRespaldoListo] = useState(false);
  const [trabajo, setTrabajo] = useState(null); // { accion, hechos, total, actual }
  const [resultado, setResultado] = useState(null);

  // Sin setState antes del primer await (regla react-hooks/set-state-in-effect).
  const cargar = useCallback(async () => {
    const [u, p, h] = await Promise.all([
      supabase.rpc("storage_uso_buckets"),
      supabase.rpc("storage_pendientes_optimizar"),
      supabase.from("storage_optimizaciones").select("bytes_antes, bytes_despues"),
    ]);
    const err = u.error || p.error || h.error;
    setError(null);
    if (err) {
      setError(
        /function|relation|does not exist/i.test(err.message)
          ? "Esta sección aún no está activada. Contacta a soporte."
          : err.message
      );
    } else {
      setUso(u.data ?? []);
      setPendientes(p.data ?? []);
      const filas = h.data ?? [];
      setHistorial({
        archivos: filas.filter((f) => f.bytes_despues < f.bytes_antes).length,
        ahorro: filas.reduce((s, f) => s + (f.bytes_antes - f.bytes_despues), 0),
      });
    }
    setCargando(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const total = uso.reduce((s, b) => s + Number(b.bytes), 0);
  const pct = Math.min(100, (total / LIMITE_BYTES) * 100);
  const bytesPend = pendientes.reduce((s, f) => s + Number(f.bytes), 0);
  const audiosPend = pendientes.filter((f) => f.bucket === "siniestros-audio");
  // Estimado: audio ~75 % menos, fotos HEIF/PNG ~90 % menos.
  const ahorroEstimado = pendientes.reduce(
    (s, f) => s + Number(f.bytes) * (f.bucket === "siniestros-audio" ? 0.75 : 0.9), 0);

  // 1. Respaldo: ZIP con los originales (sin comprimir, tal cual están).
  const respaldar = async () => {
    setResultado(null);
    const { zipSync } = await import("fflate");
    const archivos = {};
    try {
      for (let i = 0; i < pendientes.length; i++) {
        const f = pendientes[i];
        setTrabajo({ accion: "Descargando copia", hechos: i, total: pendientes.length, actual: f.path });
        const blob = await bajar(f.bucket, f.path);
        archivos[`${f.bucket}/${f.path}`] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
      }
      const zip = zipSync(archivos);
      const hoy = new Date().toISOString().slice(0, 10);
      descargarBlob(new Blob([zip], { type: "application/zip" }), `respaldo_originales_storage_${hoy}.zip`);
      setRespaldoListo(true);
    } catch (err) {
      console.error("Respaldo de almacenamiento:", err);
      setError("No se pudo descargar la copia. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setTrabajo(null);
    }
  };

  // 2. Recomprimir y reemplazar en el mismo path.
  const optimizar = async () => {
    let antes = 0, despues = 0, hechos = 0, sinCambio = 0;
    const fallos = [];
    for (let i = 0; i < pendientes.length; i++) {
      const f = pendientes[i];
      setTrabajo({ accion: "Liberando espacio", hechos: i, total: pendientes.length, actual: f.path });
      try {
        const blob = await bajar(f.bucket, f.path);
        const nombre = f.path.split("/").pop();
        const file = new File([blob], nombre, { type: f.tipo || blob.type });
        const r = f.bucket === "siniestros-audio"
          ? await comprimirAudio(file)
          : await comprimirImagenWebp(file, { maxSizeMB: 0.4, maxWidthOrHeight: 1600 });

        const conviene = r.file.size < file.size * AHORRO_MINIMO && r.file !== file;
        if (conviene) {
          const { error: upErr } = await supabase.storage
            .from(f.bucket)
            .upload(f.path, r.file, { contentType: r.tipo, upsert: true });
          if (upErr) throw upErr;
          antes += file.size;
          despues += r.file.size;
          hechos++;
        } else {
          sinCambio++;
        }
        // Se registra también lo que no convino, para que no vuelva a salir.
        await supabase.from("storage_optimizaciones").insert({
          bucket: f.bucket,
          path: f.path,
          tipo_antes: f.tipo,
          tipo_despues: conviene ? r.tipo : f.tipo,
          bytes_antes: file.size,
          bytes_despues: conviene ? r.file.size : file.size,
        });
      } catch (err) {
        fallos.push(`${f.path}: ${err.message}`);
      }
    }
    setTrabajo(null);
    setResultado({ hechos, sinCambio, antes, despues, fallos });
    setRespaldoListo(false);
    cargar();
  };

  if (cargando) {
    return (
      <div className="p-6 flex items-center gap-2 text-xs text-gray-400">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando...
      </div>
    );
  }

  return (
    <div className="p-6 grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-5">
      {/* Uso por bucket */}
      <div className="min-w-0">
        <div className="flex items-baseline justify-between mb-2">
          <p className="text-sm font-bold text-[#13193a]">
            {mb(total)} MB de 1,024 MB
          </p>
          <p className="text-xs text-gray-400 tabular-nums">{pct.toFixed(0)} % usado</p>
        </div>
        <div className="h-2 rounded-full bg-gray-100 overflow-hidden mb-4">
          <div
            className={`h-full ${pct > 85 ? "bg-red-500" : pct > 65 ? "bg-amber-500" : "bg-[#13193a]"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        {error && (
          <p className="text-xs text-red-700 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 mb-3">{error}</p>
        )}
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wider text-gray-400 border-b border-gray-100">
              <th className="py-2 font-semibold">Tipo de archivo</th>
              <th className="py-2 font-semibold text-right">Archivos</th>
              <th className="py-2 font-semibold text-right">MB</th>
              <th className="py-2 font-semibold text-right">% del total</th>
            </tr>
          </thead>
          <tbody>
            {uso.map((b) => (
              <tr key={b.bucket} className="border-b border-gray-50">
                <td className="py-2 text-[#13193a]">
                  {NOMBRES[b.bucket] ?? b.bucket}
                  {NOMBRES[b.bucket] && (
                    <span className="ml-2 font-mono text-[10px] text-gray-400">{b.bucket}</span>
                  )}
                </td>
                <td className="py-2 text-right tabular-nums">{Number(b.archivos).toLocaleString("es-MX")}</td>
                <td className="py-2 text-right tabular-nums">{mb(Number(b.bytes))}</td>
                <td className="py-2 text-right tabular-nums text-gray-400">
                  {total ? ((Number(b.bytes) / total) * 100).toFixed(1) : 0} %
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[11px] text-gray-400 mt-3 leading-relaxed">
          Los audios y fotos nuevos ya se guardan en un tamaño más ligero, sin que se note la diferencia.
        </p>
      </div>

      {/* Optimizar existentes */}
      <div className="border border-gray-100 rounded-xl p-4 h-fit">
        <p className="text-sm font-bold text-[#13193a]">Liberar espacio</p>
        <dl className="grid grid-cols-2 gap-y-1 text-xs mt-3">
          <dt className="text-gray-400">Archivos pesados</dt>
          <dd className="text-right tabular-nums">
            {pendientes.length} ({audiosPend.length} audios, {pendientes.length - audiosPend.length} fotos)
          </dd>
          <dt className="text-gray-400">Ocupan</dt>
          <dd className="text-right tabular-nums">{mb(bytesPend)} MB</dd>
          <dt className="text-gray-400">Se pueden liberar</dt>
          <dd className="text-right tabular-nums font-semibold text-emerald-700">~{mb(ahorroEstimado)} MB</dd>
          <dt className="text-gray-400">Ya liberado</dt>
          <dd className="text-right tabular-nums">{mb(historial.ahorro)} MB</dd>
        </dl>

        {trabajo ? (
          <div className="mt-4 text-xs">
            <div className="flex items-center gap-2 text-[#13193a] font-semibold">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {trabajo.accion} {trabajo.hechos + 1} de {trabajo.total}
            </div>
            <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden mt-2">
              <div className="h-full bg-[#13193a]" style={{ width: `${(trabajo.hechos / trabajo.total) * 100}%` }} />
            </div>
            <p className="text-[10px] text-amber-700 mt-2">No cierres esta página hasta que termine.</p>
          </div>
        ) : !pendientes.length ? (
          <p className="mt-4 text-xs text-emerald-700 font-semibold">Todo está en orden, no hay nada que liberar.</p>
        ) : (
          <div className="mt-4 space-y-2">
            <button
              onClick={respaldar}
              disabled={!pendientes.length}
              className="w-full py-2 rounded-lg border border-[#13193a]/20 text-xs font-semibold text-[#13193a] hover:bg-[#13193a]/5 disabled:opacity-40"
            >
              1. Descargar copia de seguridad
            </button>
            <button
              onClick={optimizar}
              disabled={!respaldoListo || !pendientes.length}
              className="w-full py-2 rounded-lg bg-[#13193a] text-white text-xs font-semibold hover:bg-[#1e2a5a] disabled:opacity-40"
            >
              2. Liberar espacio
            </button>
            <p className="text-[10px] text-gray-400 leading-relaxed">
              No se borra ningún archivo. Primero guarda la copia en tu computadora.
            </p>
          </div>
        )}

        {resultado && (
          <div className="mt-4 text-xs border-t border-gray-100 pt-3">
            <p className="font-semibold text-emerald-700">
              Listo: se liberaron {mb(resultado.antes - resultado.despues)} MB
            </p>
            {resultado.sinCambio > 0 && (
              <p className="text-gray-400">{resultado.sinCambio} archivos ya estaban ligeros y se dejaron igual.</p>
            )}
            {resultado.fallos.length > 0 && (
              <p className="text-red-600 mt-1" title={resultado.fallos.join("\n")}>
                {resultado.fallos.length} archivos no se pudieron procesar. Inténtalo de nuevo más tarde.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

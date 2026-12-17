import { useState, useEffect } from "react";
import { supabase } from "../../supabaseClient";
import { Loader2, Plus, Pencil, X, Check } from "lucide-react";
import { centavos, estaPagado } from "./abonosUtils";

// ════════════════════════════════════════════════════════════
// Pagos del mes (abonos del Estado de Cuenta)
// Card angosta a la derecha del cuadro. Cada pago es solo fecha + monto;
// se restan del TOTAL + IVA para decir cuánto falta. Vista de lectura y,
// con el lápiz, modo edición en la misma card: editar en línea, quitar,
// "+" para agregar y "Guardar" para mandar todo junto a la BD
// (tabla abonos_estado_cuenta, ver src/supabase/abonos_estado_cuenta.sql).
// No modifica pólizas ni el cuadro. Solo aplica en el modo "Mes".
// ════════════════════════════════════════════════════════════

const MESES_ABREV = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function fmt$(n) {
  return `$${Number(n).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// "2026-12-05" -> "05 dic" (+ año solo si no es el del periodo). Sin pasar
// por Date para evitar el corrimiento de un día por zona horaria.
function fmtFecha(str, anioPeriodo) {
  if (!str) return "—";
  const [y, m, d] = str.split("-");
  const base = `${d} ${MESES_ABREV[Number(m) - 1]}`;
  return Number(y) === anioPeriodo ? base : `${base} ${y}`;
}

function hoyLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

let claveTemporal = 0;
const filaNueva = (monto = "") => ({ clave: `n${++claveTemporal}`, id: null, fecha: hoyLocal(), monto });

const filaValida = (f) => f.fecha && Number(f.monto) > 0;
const filaVacia = (f) => f.id === null && f.monto === "";

const INPUT =
  "px-2 py-1.5 rounded-lg border bg-white text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#13193a]/15 focus:border-[#13193a]";

export default function AbonosEstadoCuenta({ anio, mes, total, onAbonadoChange }) {
  const [abonos, setAbonos] = useState([]);
  // Se vuelve a montar (key) al cambiar de mes, por eso arranca cargando;
  // `version` fuerza la recarga después de guardar.
  const [cargando, setCargando] = useState(true);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [borrador, setBorrador] = useState(null); // null = modo lectura
  const [intentoGuardar, setIntentoGuardar] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vigente = true;
    (async () => {
      const { data, error: err } = await supabase
        .from("abonos_estado_cuenta")
        .select("id, monto, fecha_pago")
        .eq("anio", anio)
        .eq("mes", mes)
        .order("fecha_pago", { ascending: true })
        .order("id", { ascending: true });
      if (!vigente) return;
      if (err) {
        console.error(err);
        setError("No se pudieron cargar los pagos.");
        setAbonos([]);
      } else {
        setAbonos(data || []);
      }
      setCargando(false);
    })();
    return () => {
      vigente = false;
    };
  }, [anio, mes, version]);

  const abonado = abonos.reduce((s, a) => s + Number(a.monto), 0);
  const restante = Math.max(0, centavos(total) - centavos(abonado)) / 100;
  const excedente = Math.max(0, centavos(abonado) - centavos(total)) / 100;
  const pagado = estaPagado(total, abonado);
  const pct = total > 0 ? Math.min(100, (abonado / total) * 100) : 0;

  useEffect(() => {
    onAbonadoChange?.(abonado);
  }, [abonado, onAbonadoChange]);

  // ── Edición ──
  const editando = borrador !== null;

  const abrirEdicion = (agregar = false) => {
    setError("");
    setIntentoGuardar(false);
    const filas = abonos.map((a) => ({
      clave: `e${a.id}`,
      id: a.id,
      fecha: a.fecha_pago,
      monto: Number(a.monto).toFixed(2),
    }));
    // Si se entra con "+", la fila nueva sugiere lo que falta.
    setBorrador(agregar ? [...filas, filaNueva(restante > 0 ? restante.toFixed(2) : "")] : filas);
  };

  const cambiar = (clave, campo, valor) =>
    setBorrador((b) => b.map((f) => (f.clave === clave ? { ...f, [campo]: valor } : f)));
  const quitar = (clave) => setBorrador((b) => b.filter((f) => f.clave !== clave));
  const agregar = () => setBorrador((b) => [...b, filaNueva()]);

  const guardar = async () => {
    const filas = borrador.filter((f) => !filaVacia(f));
    if (!filas.every(filaValida)) {
      setIntentoGuardar(true);
      return;
    }
    setGuardando(true);
    setError("");
    const originales = new Map(abonos.map((a) => [a.id, a]));
    const idsQuedan = new Set(filas.filter((f) => f.id !== null).map((f) => f.id));
    const borrar = abonos.filter((a) => !idsQuedan.has(a.id)).map((a) => a.id);
    const nuevos = filas
      .filter((f) => f.id === null)
      .map((f) => ({ anio, mes, fecha_pago: f.fecha, monto: Math.round(Number(f.monto) * 100) / 100 }));
    const cambiados = filas.filter((f) => {
      if (f.id === null) return false;
      const o = originales.get(f.id);
      return o.fecha_pago !== f.fecha || centavos(o.monto) !== centavos(f.monto);
    });

    const ops = [];
    if (borrar.length) ops.push(supabase.from("abonos_estado_cuenta").delete().in("id", borrar));
    if (nuevos.length) ops.push(supabase.from("abonos_estado_cuenta").insert(nuevos));
    for (const f of cambiados) {
      ops.push(
        supabase
          .from("abonos_estado_cuenta")
          .update({ fecha_pago: f.fecha, monto: Math.round(Number(f.monto) * 100) / 100 })
          .eq("id", f.id),
      );
    }
    const resultados = await Promise.all(ops);
    setGuardando(false);
    const fallo = resultados.find((r) => r.error);
    if (fallo) {
      console.error(fallo.error);
      setError("No se pudo guardar. Revisa tu conexión y que tengas rol de Administración.");
      setVersion((v) => v + 1); // muestra lo que sí quedó guardado
      return;
    }
    setBorrador(null);
    setVersion((v) => v + 1);
  };

  // ── Render ──
  return (
    <div className="w-full lg:w-72 shrink-0 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      {/* Resumen */}
      <div className="px-4 pt-3.5 pb-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] text-gray-400 uppercase tracking-wide">
            Pagos {MESES_ABREV[mes - 1]} {anio}
          </p>
          {!editando && !cargando && abonos.length > 0 && (
            <button
              onClick={() => abrirEdicion(false)}
              title="Editar pagos"
              className="-mr-1.5 p-1.5 rounded-lg text-gray-400 hover:text-[#13193a] hover:bg-gray-100 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {cargando ? (
          <div className="h-7 flex items-center">
            <Loader2 className="w-4 h-4 animate-spin text-gray-300" />
          </div>
        ) : pagado ? (
          <p className="flex items-center gap-1.5 text-xl font-bold text-emerald-600">
            <Check className="w-5 h-5" strokeWidth={3} />
            Pagado
          </p>
        ) : (
          <p className="text-xl font-bold text-[#13193a] tabular-nums leading-7">{fmt$(restante)}</p>
        )}
        {!cargando && (
          <p className="text-[11px] text-gray-400 tabular-nums">
            {pagado
              ? excedente > 0
                ? `${fmt$(excedente)} a favor`
                : `${fmt$(total)} cubiertos`
              : `faltan de ${fmt$(total)}`}
          </p>
        )}

        <div className="mt-2.5 h-1 rounded-full bg-gray-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${pagado ? "bg-emerald-500" : "bg-[#2d3d6b]"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Lista de pagos — lectura */}
      {!cargando && !editando && (
        <>
          {abonos.length > 0 && (
            <ul className="border-t border-gray-100 divide-y divide-gray-50">
              {abonos.map((a) => (
                <li key={a.id} className="flex items-center justify-between px-4 py-2 text-xs">
                  <span className="text-gray-500 tabular-nums">{fmtFecha(a.fecha_pago, anio)}</span>
                  <span className="font-semibold text-gray-800 tabular-nums">{fmt$(a.monto)}</span>
                </li>
              ))}
            </ul>
          )}
          <button
            onClick={() => abrirEdicion(true)}
            className="w-full flex items-center justify-center gap-1.5 border-t border-gray-100 py-2.5 text-xs font-semibold text-[#2d3d6b] hover:bg-gray-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Agregar pago
          </button>
        </>
      )}

      {/* Lista de pagos — edición */}
      {editando && (
        <div className="border-t border-gray-100">
          <div className="px-3 pt-2.5 space-y-1.5">
            {borrador.map((f) => {
              const mal = intentoGuardar && !filaVacia(f) && !filaValida(f);
              return (
                <div key={f.clave} className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={f.fecha}
                    onChange={(e) => cambiar(f.clave, "fecha", e.target.value)}
                    className={`${INPUT} w-[7.25rem] shrink-0 [&::-webkit-calendar-picker-indicator]:opacity-50 ${mal && !f.fecha ? "border-red-300" : "border-gray-200"}`}
                  />
                  <div className="relative flex-1 min-w-0">
                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-gray-400">$</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      value={f.monto}
                      onChange={(e) => cambiar(f.clave, "monto", e.target.value)}
                      className={`${INPUT} w-full pl-5 text-right [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none font-semibold tabular-nums ${
                        mal && !(Number(f.monto) > 0) ? "border-red-300" : "border-gray-200"
                      }`}
                    />
                  </div>
                  <button
                    onClick={() => quitar(f.clave)}
                    title="Quitar"
                    className="p-1 rounded-md text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
            <button
              onClick={agregar}
              className="w-full flex items-center justify-center gap-1 rounded-lg border border-dashed border-gray-200 py-1.5 text-[11px] font-semibold text-gray-400 hover:text-[#13193a] hover:border-gray-300 transition-colors"
            >
              <Plus className="w-3 h-3" />
              Agregar
            </button>
          </div>
          <div className="flex gap-2 px-3 py-3">
            <button
              onClick={() => setBorrador(null)}
              disabled={guardando}
              className="flex-1 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-500 hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              onClick={guardar}
              disabled={guardando}
              className="flex-1 py-1.5 rounded-lg bg-[#13193a] hover:bg-[#1e2a50] text-white text-xs font-semibold disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {guardando && <Loader2 className="w-3 h-3 animate-spin" />}
              Guardar
            </button>
          </div>
        </div>
      )}

      {error && <p className="px-4 pb-3 text-[11px] text-red-600">{error}</p>}
    </div>
  );
}

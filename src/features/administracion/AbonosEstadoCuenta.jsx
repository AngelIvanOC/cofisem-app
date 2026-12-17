import { useState, useEffect } from "react";
import { supabase } from "../../supabaseClient";
import { Loader2, Plus, Trash2, X, Check } from "lucide-react";
import { centavos, estaPagado } from "./abonosUtils";

// ════════════════════════════════════════════════════════════
// Abonos del Estado de Cuenta
// Registro de cada transferencia/depósito con que el cliente va pagando
// el TOTAL + IVA del mes. Vive en la tabla abonos_estado_cuenta (ver
// src/supabase/abonos_estado_cuenta.sql) y NO modifica las pólizas ni el
// cálculo del cuadro: solo resta lo abonado del total para decir cuánto
// falta. Solo aplica en el modo "Mes" (los abonos se ligan a un mes).
// Estilo: mismo lenguaje que AdminPagos (etiquetas 11px en mayúsculas
// gris, encabezado de tabla claro, modal con fondo difuminado).
// ════════════════════════════════════════════════════════════

const METODOS = [
  { id: "TRANSFERENCIA", label: "Transferencia" },
  { id: "DEPOSITO", label: "Depósito" },
  { id: "EFECTIVO", label: "Efectivo" },
  { id: "OTRO", label: "Otro" },
];

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const MESES_ABREV = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function fmt$(n) {
  return `$${Number(n).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// "2026-12-05" -> "05 dic 2026" sin pasar por Date (evita el corrimiento
// de un día por zona horaria con columnas tipo date).
function fmtFecha(str) {
  if (!str) return "—";
  const [y, m, d] = str.split("-");
  return `${d} ${MESES_ABREV[Number(m) - 1]} ${y}`;
}

function hoyLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const LABEL = "block text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1.5";
const INPUT =
  "w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#13193a]/15 focus:border-[#13193a]";
const TH = "text-[11px] font-semibold text-gray-400 uppercase tracking-wide px-5 py-2.5";

// ── Modal para registrar un abono ─────────────────────────────
function ModalRegistrarAbono({ anio, mes, restante, onClose, onGuardado }) {
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(hoyLocal());
  const [metodo, setMetodo] = useState("TRANSFERENCIA");
  const [referencia, setReferencia] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const montoNum = Number(monto);
  const puedeGuardar = monto !== "" && montoNum > 0 && fecha && !guardando;

  const guardar = async () => {
    if (!puedeGuardar) return;
    setGuardando(true);
    setError("");
    const { error: err } = await supabase.from("abonos_estado_cuenta").insert({
      anio,
      mes,
      monto: Math.round(montoNum * 100) / 100,
      fecha_pago: fecha,
      metodo,
      referencia: referencia.trim() || null,
    });
    setGuardando(false);
    if (err) {
      console.error(err);
      setError("No se pudo registrar el pago. Revisa tu conexión y que tengas rol de Administración.");
      return;
    }
    onGuardado();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ backdropFilter: "blur(8px)", backgroundColor: "rgba(10,15,40,0.55)" }}
      onClick={onClose}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-sm font-bold text-[#13193a]">Registrar pago</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              {MESES[mes - 1]} {anio}
              {restante > 0 && (
                <>
                  {" "}· faltan <span className="font-semibold text-gray-500 tabular-nums">{fmt$(restante)}</span>
                </>
              )}
            </p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center text-gray-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <div className="flex items-baseline justify-between">
              <label className={LABEL}>Monto recibido</label>
              {restante > 0 && (
                <button
                  type="button"
                  onClick={() => setMonto(restante.toFixed(2))}
                  className="text-[11px] font-semibold text-[#2d3d6b] hover:text-[#13193a]"
                >
                  Liquidar {fmt$(restante)}
                </button>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold">$</span>
              <input
                type="number"
                step="0.01"
                min="0"
                autoFocus
                placeholder="0.00"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                className={`${INPUT} pl-7 font-bold tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL}>Fecha del pago</label>
              <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={INPUT} />
            </div>
            <div>
              <label className={LABEL}>Forma de pago</label>
              <select value={metodo} onChange={(e) => setMetodo(e.target.value)} className={INPUT}>
                {METODOS.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={LABEL}>
              Referencia <span className="normal-case font-normal tracking-normal">(opcional)</span>
            </label>
            <input
              type="text"
              maxLength={80}
              placeholder="Banco, folio o nota"
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
              className={INPUT}
            />
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>

        <div className="flex gap-3 px-6 pb-6">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50"
          >
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={!puedeGuardar}
            className="flex-1 py-2.5 rounded-xl bg-[#13193a] hover:bg-[#1e2a50] text-white text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2 transition-all shadow-lg shadow-[#13193a]/15"
          >
            {guardando ? <Loader2 className="animate-spin w-4 h-4" /> : <Check className="w-4 h-4" />}
            Guardar pago
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Tarjeta del mes ──────────────────────────────────────────
export default function AbonosEstadoCuenta({ anio, mes, total, onAbonadoChange }) {
  const [abonos, setAbonos] = useState([]);
  // El componente se vuelve a montar (key) al cambiar de mes, por eso
  // arranca en "cargando"; `version` fuerza la recarga tras guardar/borrar.
  const [cargando, setCargando] = useState(true);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [modalAbierto, setModalAbierto] = useState(false);
  const [confirmarId, setConfirmarId] = useState(null);
  const [borrandoId, setBorrandoId] = useState(null);

  useEffect(() => {
    let vigente = true;
    (async () => {
      const { data, error: err } = await supabase
        .from("abonos_estado_cuenta")
        .select("id, monto, fecha_pago, metodo, referencia, created_at")
        .eq("anio", anio)
        .eq("mes", mes)
        .order("fecha_pago", { ascending: true })
        .order("id", { ascending: true });
      if (!vigente) return;
      if (err) {
        console.error(err);
        setError("No se pudieron cargar los pagos del mes.");
        setAbonos([]);
      } else {
        setError("");
        setAbonos(data || []);
      }
      setCargando(false);
    })();
    return () => {
      vigente = false;
    };
  }, [anio, mes, version]);

  const recargar = () => setVersion((v) => v + 1);

  const abonado = abonos.reduce((s, a) => s + Number(a.monto), 0);
  const restante = Math.max(0, (centavos(total) - centavos(abonado)) / 100);
  const excedente = Math.max(0, (centavos(abonado) - centavos(total)) / 100);
  const pagado = estaPagado(total, abonado);
  const pct = total > 0 ? Math.min(100, (abonado / total) * 100) : 0;

  useEffect(() => {
    onAbonadoChange?.(abonado);
  }, [abonado, onAbonadoChange]);

  const borrar = async (id) => {
    setBorrandoId(id);
    const { error: err } = await supabase.from("abonos_estado_cuenta").delete().eq("id", id);
    setBorrandoId(null);
    setConfirmarId(null);
    if (err) {
      console.error(err);
      setError("No se pudo eliminar el pago.");
      return;
    }
    recargar();
  };

  // Saldo restante después de cada abono, en orden de fecha.
  const filas = abonos.map((a, i) => {
    const acumulado = abonos.slice(0, i + 1).reduce((s, x) => s + centavos(x.monto), 0);
    return { ...a, saldo: Math.max(0, centavos(total) - acumulado) / 100 };
  });

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      {/* Resumen: una sola cifra protagonista (lo que falta) + avance */}
      <div className="px-5 pt-4 pb-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] text-gray-400 uppercase tracking-wide">
              Pagos de {MESES[mes - 1]} {anio}
            </p>
            {cargando ? (
              <div className="h-8 flex items-center">
                <Loader2 className="w-4 h-4 animate-spin text-gray-300" />
              </div>
            ) : pagado ? (
              <p className="text-2xl font-bold text-emerald-600 flex items-center gap-2">
                <Check className="w-6 h-6" strokeWidth={3} />
                Mes pagado
              </p>
            ) : (
              <p className="text-2xl font-bold text-[#13193a] tabular-nums">
                {fmt$(restante)} <span className="text-sm font-medium text-gray-400">por pagar</span>
              </p>
            )}
          </div>

          <div className="flex items-center gap-5">
            <div className="text-right">
              <p className="text-[11px] text-gray-400 uppercase tracking-wide">Abonado</p>
              <p className="text-sm font-bold text-gray-700 tabular-nums">{fmt$(abonado)}</p>
            </div>
            <div className="w-px h-8 bg-gray-200" />
            <div className="text-right">
              <p className="text-[11px] text-gray-400 uppercase tracking-wide">Total + IVA</p>
              <p className="text-sm font-bold text-gray-700 tabular-nums">{fmt$(total)}</p>
            </div>
            {excedente > 0 && (
              <>
                <div className="w-px h-8 bg-gray-200" />
                <div className="text-right">
                  <p className="text-[11px] text-gray-400 uppercase tracking-wide">Saldo a favor</p>
                  <p className="text-sm font-bold text-emerald-600 tabular-nums">{fmt$(excedente)}</p>
                </div>
              </>
            )}
            <button
              onClick={() => setModalAbierto(true)}
              className={`ml-1 flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                pagado
                  ? "border border-gray-200 text-[#13193a] hover:bg-gray-50"
                  : "bg-[#13193a] hover:bg-[#1e2a50] text-white"
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              Registrar pago
            </button>
          </div>
        </div>

        <div className="mt-3 h-1.5 rounded-full bg-gray-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${pagado ? "bg-emerald-500" : "bg-[#2d3d6b]"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {error && <p className="px-5 pb-3 text-xs text-red-600">{error}</p>}

      {/* Historial */}
      {!cargando && filas.length === 0 && (
        <div className="border-t border-gray-100 px-5 py-6 text-center text-xs text-gray-400">
          Aún no hay pagos registrados para este mes.
        </div>
      )}
      {!cargando && filas.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-gray-50/80 border-y border-gray-100">
                <th className={`${TH} text-left`}>Fecha</th>
                <th className={`${TH} text-left`}>Forma de pago</th>
                <th className={`${TH} text-left`}>Referencia</th>
                <th className={`${TH} text-right`}>Monto</th>
                <th className={`${TH} text-right`}>Saldo</th>
                <th className="w-20" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filas.map((a) => (
                <tr key={a.id} className="group hover:bg-gray-50/60 transition-colors">
                  <td className="px-5 py-2.5 text-gray-700 tabular-nums whitespace-nowrap">{fmtFecha(a.fecha_pago)}</td>
                  <td className="px-5 py-2.5 text-gray-600">
                    {METODOS.find((m) => m.id === a.metodo)?.label ?? a.metodo}
                  </td>
                  <td className="px-5 py-2.5 text-gray-400">{a.referencia || "—"}</td>
                  <td className="px-5 py-2.5 text-right font-semibold text-[#13193a] tabular-nums">{fmt$(a.monto)}</td>
                  <td className={`px-5 py-2.5 text-right tabular-nums ${a.saldo === 0 ? "text-emerald-600 font-semibold" : "text-gray-400"}`}>
                    {fmt$(a.saldo)}
                  </td>
                  <td className="pr-4 py-2.5 text-right whitespace-nowrap">
                    {confirmarId === a.id ? (
                      <span className="inline-flex items-center gap-1">
                        <button
                          onClick={() => borrar(a.id)}
                          disabled={borrandoId === a.id}
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          {borrandoId === a.id ? <Loader2 className="w-3 h-3 animate-spin" /> : "Eliminar"}
                        </button>
                        <button
                          onClick={() => setConfirmarId(null)}
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:bg-gray-100"
                        >
                          No
                        </button>
                      </span>
                    ) : (
                      <button
                        onClick={() => setConfirmarId(a.id)}
                        title="Eliminar pago"
                        className="p-1.5 rounded-lg text-gray-300 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-red-500 hover:bg-red-50 transition-all"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalAbierto && (
        <ModalRegistrarAbono
          anio={anio}
          mes={mes}
          restante={restante}
          onClose={() => setModalAbierto(false)}
          onGuardado={() => {
            setModalAbierto(false);
            recargar();
          }}
        />
      )}
    </div>
  );
}

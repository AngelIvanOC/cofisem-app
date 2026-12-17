import { useState, useEffect } from "react";
import { supabase } from "../../supabaseClient";
import { Loader2, Plus, Trash2, Wallet, CheckCircle2 } from "lucide-react";
import { centavos, estaPagado } from "./abonosUtils";

// ════════════════════════════════════════════════════════════
// Abonos del Estado de Cuenta
// Registro de cada transferencia/depósito con que el cliente va pagando
// el TOTAL + IVA del mes. Vive en la tabla abonos_estado_cuenta (ver
// src/supabase/abonos_estado_cuenta.sql) y NO modifica las pólizas ni el
// cálculo del cuadro: solo resta lo abonado del total para decir cuánto
// falta. Solo aplica en el modo "Mes" (los abonos se ligan a un mes).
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

function fmt$(n) {
  return `$${Number(n).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// "2026-12-05" -> "05/12/2026" sin pasar por Date (evita el corrimiento
// de un día por zona horaria con fechas tipo date).
function fmtFechaCorta(str) {
  if (!str) return "—";
  const [y, m, d] = str.split("-");
  return `${d}/${m}/${y}`;
}

function hoyLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function AbonosEstadoCuenta({ anio, mes, total, onAbonadoChange }) {
  const [abonos, setAbonos] = useState([]);
  // El componente se vuelve a montar (key) al cambiar de mes, por eso
  // arranca en "cargando"; `version` fuerza la recarga tras guardar/borrar.
  const [cargando, setCargando] = useState(true);
  const [version, setVersion] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [borrandoId, setBorrandoId] = useState(null);
  const [error, setError] = useState("");
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(hoyLocal());
  const [metodo, setMetodo] = useState("TRANSFERENCIA");
  const [referencia, setReferencia] = useState("");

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
        setError("No se pudieron cargar los abonos del mes.");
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

  const cargar = () => setVersion((v) => v + 1);

  const abonado = abonos.reduce((s, a) => s + Number(a.monto), 0);
  const restante = Math.max(0, (centavos(total) - centavos(abonado)) / 100);
  const excedente = Math.max(0, (centavos(abonado) - centavos(total)) / 100);
  const pagado = estaPagado(total, abonado);
  const pct = total > 0 ? Math.min(100, (abonado / total) * 100) : 0;

  useEffect(() => {
    onAbonadoChange?.(abonado);
  }, [abonado, onAbonadoChange]);

  const montoNum = Number(monto);
  const puedeGuardar = monto !== "" && montoNum > 0 && fecha && !guardando;

  const registrar = async (e) => {
    e.preventDefault();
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
    if (err) {
      console.error(err);
      setError("No se pudo registrar el abono. Verifica tu conexión y que tengas rol de Administración.");
    } else {
      setMonto("");
      setReferencia("");
      cargar();
    }
    setGuardando(false);
  };

  const borrar = async (a) => {
    if (!window.confirm(`¿Eliminar el abono de ${fmt$(a.monto)} del ${fmtFechaCorta(a.fecha_pago)}?`)) return;
    setBorrandoId(a.id);
    setError("");
    const { error: err } = await supabase.from("abonos_estado_cuenta").delete().eq("id", a.id);
    if (err) {
      console.error(err);
      setError("No se pudo eliminar el abono.");
    } else {
      cargar();
    }
    setBorrandoId(null);
  };

  const inp =
    "px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#13193a]/15 focus:border-[#13193a] transition-all";

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-[#13193a]" />
          <h2 className="text-sm font-bold text-[#13193a]">
            Pagos recibidos · {MESES[mes - 1]} {anio}
          </h2>
        </div>
        {pagado ? (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-100 text-green-700 text-xs font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Mes pagado
          </span>
        ) : (
          <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-700 text-xs font-semibold">
            Pago pendiente
          </span>
        )}
      </div>

      <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        {/* Resumen + formulario */}
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 px-2 py-2.5">
              <p className="text-[11px] text-gray-500">Total + IVA</p>
              <p className="text-sm font-bold text-[#13193a]">{fmt$(total)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-2 py-2.5">
              <p className="text-[11px] text-gray-500">Abonado</p>
              <p className="text-sm font-bold text-[#13193a]">{fmt$(abonado)}</p>
            </div>
            <div className={`rounded-xl px-2 py-2.5 ${pagado ? "bg-green-50" : "bg-amber-50"}`}>
              <p className="text-[11px] text-gray-500">{excedente > 0 ? "Saldo a favor" : "Falta"}</p>
              <p className={`text-sm font-bold ${pagado ? "text-green-700" : "text-amber-700"}`}>
                {fmt$(excedente > 0 ? excedente : restante)}
              </p>
            </div>
          </div>

          <div>
            <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${pagado ? "bg-green-500" : "bg-amber-400"}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] text-gray-500 text-right">{pct.toFixed(0)}% cubierto</p>
          </div>

          <form onSubmit={registrar} className="space-y-2.5 rounded-xl border border-gray-100 p-3">
            <p className="text-xs font-semibold text-gray-700">Registrar abono</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-[11px] text-gray-500 font-medium">
                Monto
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  value={monto}
                  onChange={(e) => setMonto(e.target.value)}
                  className={inp}
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-gray-500 font-medium">
                Fecha del pago
                <input
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className={inp}
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-gray-500 font-medium">
                Forma de pago
                <select value={metodo} onChange={(e) => setMetodo(e.target.value)} className={inp}>
                  {METODOS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-gray-500 font-medium">
                Referencia (opcional)
                <input
                  type="text"
                  maxLength={80}
                  placeholder="Folio, banco, nota…"
                  value={referencia}
                  onChange={(e) => setReferencia(e.target.value)}
                  className={inp}
                />
              </label>
            </div>
            {restante > 0 && (
              <button
                type="button"
                onClick={() => setMonto(restante.toFixed(2))}
                className="text-[11px] text-[#2d3d6b] underline hover:text-[#13193a]"
              >
                Usar lo que falta ({fmt$(restante)})
              </button>
            )}
            <button
              type="submit"
              disabled={!puedeGuardar}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#13193a] text-white text-sm font-medium disabled:opacity-40 hover:bg-[#1e2a50] transition-all"
            >
              {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Registrar abono
            </button>
            {error && <p className="text-xs text-red-600">{error}</p>}
          </form>
        </div>

        {/* Historial de abonos */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#13193a] text-white">
                <th className="px-3 py-2 text-left font-semibold">#</th>
                <th className="px-3 py-2 text-left font-semibold">Fecha</th>
                <th className="px-3 py-2 text-left font-semibold">Forma de pago</th>
                <th className="px-3 py-2 text-left font-semibold">Referencia</th>
                <th className="px-3 py-2 text-right font-semibold">Monto</th>
                <th className="px-3 py-2 text-right font-semibold">Saldo</th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-400">
                    <Loader2 className="w-4 h-4 animate-spin inline" /> Cargando abonos…
                  </td>
                </tr>
              ) : abonos.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-400">
                    Aún no hay abonos registrados para este mes.
                  </td>
                </tr>
              ) : (
                (() => {
                  let acumulado = 0;
                  return abonos.map((a, i) => {
                    acumulado += Number(a.monto);
                    const saldo = Math.max(0, (centavos(total) - centavos(acumulado)) / 100);
                    return (
                      <tr key={a.id} className={`border-b border-gray-100 ${i % 2 ? "bg-slate-50" : "bg-white"}`}>
                        <td className="px-3 py-2 text-gray-500">{i + 1}</td>
                        <td className="px-3 py-2 text-gray-700">{fmtFechaCorta(a.fecha_pago)}</td>
                        <td className="px-3 py-2 text-gray-700">
                          {METODOS.find((m) => m.id === a.metodo)?.label ?? a.metodo}
                        </td>
                        <td className="px-3 py-2 text-gray-500">{a.referencia || "—"}</td>
                        <td className="px-3 py-2 text-right font-medium text-gray-800">{fmt$(a.monto)}</td>
                        <td className={`px-3 py-2 text-right ${saldo === 0 ? "text-green-700 font-semibold" : "text-gray-600"}`}>
                          {fmt$(saldo)}
                        </td>
                        <td className="px-2 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => borrar(a)}
                            disabled={borrandoId === a.id}
                            title="Eliminar abono"
                            className="p-1 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-40"
                          >
                            {borrandoId === a.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  });
                })()
              )}
            </tbody>
            {abonos.length > 0 && (
              <tfoot>
                <tr className="bg-gray-100 font-semibold">
                  <td colSpan={4} className="px-3 py-2 text-gray-800">Total abonado</td>
                  <td className="px-3 py-2 text-right text-gray-800">{fmt$(abonado)}</td>
                  <td className={`px-3 py-2 text-right ${pagado ? "text-green-700" : "text-amber-700"}`}>
                    {fmt$(restante)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}

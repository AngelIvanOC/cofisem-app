// /polizas/buscar — ANALISTA y ADMINISTRACION: buscan una póliza COFISEM
// entre TODAS las oficinas y ven en qué corte se registró y dónde está
// cada una de sus cuotas (en qué corte se cobró, para cuál está
// programada o si sigue pendiente en Pagos). Solo lectura.
// La regla de "dónde está" vive en ubicacionCuota.js.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "../../supabaseClient";
import { fetchOficinas, oficinaDeCorte } from "../../services/oficinasCorte";
import { cuotasDePoliza, polizaCancelada, etiquetaCancelada } from "../pagos/cuotasCofisem";
import { ubicacionCuota, ajustarPorCorteCerrado, estadoCorte } from "./ubicacionCuota";
import { hoyISO } from "../../utils/fecha";

const HOY = hoyISO();
const LIMITE = 50;
const n = (v) => parseFloat(v) || 0;
const $ = (v) =>
  `$${n(v).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmt = (d) =>
  d
    ? new Date(d + "T00:00:00").toLocaleDateString("es-MX", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "—";

const SELECT = `
  id, numero_poliza, folio, aseguradora, asegurado_nombre, vendedor_nombre,
  placas, num_serie, forma_pago, fecha_corte, fecha_emision, vigencia_inicio,
  vigencia_fin, prima_anual, prima_primer_pago, prima_primer_pago_neta,
  efectivo, cheque, tdc, pol_pend_pago, comprobante_cheque_url,
  comprobante_tdc_url, registro_parcial, num_cuota_pago, poliza_id,
  poliza_gaman_estatus, oficina_id, completado, cancelada, perdida,
  pagos_cofisem(*, pago_gaman:pagos(monto, estatus, fecha_pago, fecha_vencimiento))
`;

const LUGAR_META = {
  CORTE: { label: "Corte del", corto: "En corte", cls: "text-[#1447e6]" },
  PROGRAMADA: { label: "Programada para el corte del", corto: "Programada", cls: "text-gray-600" },
  PAGOS: { label: "En Pagos · venció", corto: "En Pagos", cls: "text-amber-700" },
  FUERA: { label: "Sin corte", corto: "Sin corte", cls: "text-gray-400" },
};

// Quita lo que rompe el filtro .or() de PostgREST.
const limpiar = (s) => s.replace(/[,()*%\\]/g, " ").trim();

const claveCorte = (oficina, fecha) => `${oficina}|${fecha}`;

function Badge({ meta }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${meta.cls}`}
    >
      {meta.label}
    </span>
  );
}

export default function BuscarPolizas() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [texto, setTexto] = useState(searchParams.get("q") || "");
  const [oficinaFiltro, setOficinaFiltro] = useState("");
  const [oficinas, setOficinas] = useState([]);
  const [resultados, setPolizas] = useState([]);
  const [cortes, setCortes] = useState({});
  const [cargando, setCargando] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [selId, setSelId] = useState(Number(searchParams.get("poliza")) || null);

  useEffect(() => {
    fetchOficinas().then(setOficinas).catch((e) => setErrorMsg(e.message));
  }, []);

  const q = limpiar(texto);
  // Con menos de 3 caracteres no se busca (y no se muestra lo anterior).
  const polizas = useMemo(() => (q.length >= 3 ? resultados : []), [q, resultados]);

  useEffect(() => {
    if (q.length < 3) return;
    let activo = true;
    const t = setTimeout(async () => {
      setCargando(true);
      try {
        // Palabras en cualquier orden intermedio ("jose garcia" encuentra
        // "JOSE LUIS GARCIA") y una letra con acento cuenta como cualquier
        // letra (en la BD los nombres casi siempre van sin acento).
        const like = `%${q.split(/\s+/).map((w) => w.replace(/[áéíóúüñ]/gi, "_")).join("%")}%`;
        let query = supabase
          .from("polizas_cofisem")
          .select(SELECT)
          .or(
            ["numero_poliza", "folio", "asegurado_nombre", "vendedor_nombre", "placas", "num_serie"]
              .map((c) => `${c}.ilike.${like}`)
              .join(","),
          )
          .order("fecha_corte", { ascending: false })
          .order("id", { ascending: false })
          .limit(LIMITE);
        if (oficinaFiltro) query = query.eq("oficina_id", Number(oficinaFiltro));
        const { data, error } = await query;
        if (error) throw error;
        if (!activo) return;
        setPolizas(data ?? []);
        setErrorMsg(null);
      } catch (e) {
        if (activo) setErrorMsg(e.message);
      } finally {
        if (activo) setCargando(false);
      }
    }, 350);
    return () => {
      activo = false;
      clearTimeout(t);
    };
  }, [q, oficinaFiltro]);

  // Guarda la búsqueda en la URL para poder volver desde "Ver corte".
  useEffect(() => {
    const p = {};
    if (texto) p.q = texto;
    if (selId) p.poliza = String(selId);
    setSearchParams(p, { replace: true });
  }, [texto, selId, setSearchParams]);

  // Cuotas y ubicación (sin el ajuste por corte cerrado todavía).
  const filas = useMemo(
    () =>
      polizas.map((p) => {
        const oficinaCorte = oficinaDeCorte(oficinas, p.oficina_id);
        const cuotas = cuotasDePoliza(p)
          .sort((a, b) => (a.num_cuota ?? 1) - (b.num_cuota ?? 1))
          .map((c) => ({ ...c, _ubic: ubicacionCuota(c, p, HOY) }));
        return { p, oficinaCorte, cuotas };
      }),
    [polizas, oficinas],
  );

  // Estado de todos los cortes que aparecen (registro de la póliza y cuotas).
  useEffect(() => {
    const pares = new Map();
    for (const f of filas) {
      if (f.p.fecha_corte) pares.set(claveCorte(f.oficinaCorte, f.p.fecha_corte), [f.oficinaCorte, f.p.fecha_corte]);
      for (const c of f.cuotas) {
        if (c._ubic.fecha) pares.set(claveCorte(f.oficinaCorte, c._ubic.fecha), [f.oficinaCorte, c._ubic.fecha]);
      }
    }
    if (pares.size === 0) return;
    const fechas = [...new Set([...pares.values()].map(([, d]) => d))];
    const ofis = [...new Set([...pares.values()].map(([o]) => o))];
    let activo = true;
    supabase
      .from("corte_efectivo_entrega")
      .select("oficina_id, fecha_corte, cerrado, estatus_revision")
      .in("fecha_corte", fechas)
      .in("oficina_id", ofis)
      .then(({ data, error }) => {
        if (!activo) return;
        if (error) return setErrorMsg(error.message);
        const m = {};
        for (const r of data ?? []) m[claveCorte(r.oficina_id, r.fecha_corte)] = r;
        setCortes(m);
      });
    return () => {
      activo = false;
    };
  }, [filas]);

  const nombreOficina = (id) =>
    (oficinas.find((o) => o.id === id)?.nombre ?? "—").replace(/^COFISEM\s+/i, "");

  const corteDe = (oficina, fecha) => cortes[claveCorte(oficina, fecha)] ?? null;

  const resumen = (f) => {
    const cuotas = f.cuotas.map((c) => ({
      ...c,
      _ubic: ajustarPorCorteCerrado(c._ubic, corteDe(f.oficinaCorte, c._ubic.fecha)),
    }));
    const cobradas = cuotas.filter((c) => c._info.bucket !== "PENDIENTE").length;
    const proxima = cuotas.find((c) => c._info.bucket === "PENDIENTE" && c._ubic.lugar !== "FUERA");
    return { cuotas, cobradas, proxima };
  };

  const sel = filas.find((f) => f.p.id === selId) ?? null;

  const linkCorte = (oficina, fecha, polizaId) =>
    `/corte/ver?oficina=${oficina}&fecha=${fecha}&desde=buscar&q=${encodeURIComponent(texto)}&poliza=${polizaId}`;

  const estadoPoliza = (p) => {
    if (polizaCancelada(p))
      return { label: etiquetaCancelada(p), cls: "bg-red-50 text-red-700 border-red-200" };
    if (p.perdida) return { label: "Perdida", cls: "bg-gray-100 text-gray-500 border-gray-200" };
    return p.completado
      ? { label: "Completa", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" }
      : { label: "Pendiente", cls: "bg-amber-50 text-amber-700 border-amber-200" };
  };

  return (
    <div className="p-3 sm:p-4 lg:p-6 min-h-full bg-gray-50 space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <h1 className="text-xl lg:text-2xl font-bold text-[#1447e6] mr-2">Buscar pólizas</h1>
        <input
          type="text"
          autoFocus
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Número de póliza, folio, asegurado, vendedor, placas o serie…"
          className="basis-full sm:basis-auto sm:flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#1447e6]/15 focus:border-[#1447e6]"
        />
        <select
          value={oficinaFiltro}
          onChange={(e) => setOficinaFiltro(e.target.value)}
          className="basis-full sm:basis-auto min-w-0 px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-600 focus:outline-none focus:ring-2 focus:ring-[#1447e6]/15 focus:border-[#1447e6]"
        >
          <option value="">Todas las oficinas</option>
          {oficinas.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre}
            </option>
          ))}
        </select>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_420px] items-start">
        {/* ── Resultados ── */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100 text-xs text-gray-500">
            <span>
              {q.length < 3
                ? "Escribe al menos 3 letras o números"
                : cargando
                  ? "Buscando…"
                  : `${polizas.length}${polizas.length === LIMITE ? "+" : ""} resultados`}
            </span>
            {cargando && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1447e6]" />}
          </div>

          {/* Tabla (xl) */}
          <table className="hidden xl:table w-full text-sm table-fixed">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-gray-400 border-b border-gray-100">
                <th className="px-4 py-2 w-[30%]">Póliza</th>
                <th className="px-3 py-2">Asegurado</th>
                <th className="px-3 py-2 w-[17%]">Día de corte</th>
                <th className="px-3 py-2 w-[17%]">Cuotas</th>
                <th className="px-3 py-2 w-[100px]">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filas.map((f) => {
                const { cuotas, cobradas, proxima } = resumen(f);
                const activa = f.p.id === selId;
                return (
                  <tr
                    key={f.p.id}
                    onClick={() => setSelId(f.p.id)}
                    className={`cursor-pointer transition-colors ${
                      activa ? "bg-[#1447e6]/5" : "hover:bg-gray-50"
                    }`}
                  >
                    <td className={`px-4 py-2 ${activa ? "border-l-4 border-[#1447e6]" : ""}`}>
                      <div className="font-mono font-bold text-[#1447e6] truncate" title={f.p.numero_poliza || f.p.folio || ""}>
                        {f.p.numero_poliza || f.p.folio || "—"}
                      </div>
                      <div className="text-xs text-gray-500 truncate">
                        {f.p.aseguradora || "—"}
                        {f.p.folio && f.p.numero_poliza ? ` · ${f.p.folio}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-gray-700 truncate" title={f.p.asegurado_nombre || ""}>
                        {f.p.asegurado_nombre || "—"}
                      </div>
                      <div className="text-xs text-gray-400 truncate">{nombreOficina(f.p.oficina_id)}</div>
                    </td>
                    <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{fmt(f.p.fecha_corte)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="font-semibold text-gray-700">
                        {cobradas}/{cuotas.length} <span className="font-normal text-gray-400">cobradas</span>
                      </div>
                      {proxima?._ubic.fecha && (
                        <div className="text-xs text-gray-400">próx. {fmt(proxima._ubic.fecha)}</div>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <Badge meta={estadoPoliza(f.p)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Tarjetas (abajo de xl) */}
          <div className="xl:hidden divide-y divide-gray-100">
            {filas.map((f) => {
              const { cuotas, cobradas, proxima } = resumen(f);
              const activa = f.p.id === selId;
              return (
                <div
                  key={f.p.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelId(activa ? null : f.p.id)}
                  className={`w-full text-left px-4 py-2.5 cursor-pointer ${activa ? "bg-[#1447e6]/5" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#1447e6] truncate">
                      {f.p.numero_poliza || f.p.folio || "—"}
                    </span>
                    <Badge meta={estadoPoliza(f.p)} />
                  </div>
                  <div className="text-xs text-gray-600 truncate">
                    {f.p.aseguradora} · {f.p.asegurado_nombre || "—"}
                  </div>
                  <div className="text-xs text-gray-400">
                    {nombreOficina(f.p.oficina_id)} · Corte {fmt(f.p.fecha_corte)} · Cuotas{" "}
                    {cobradas}/{cuotas.length}
                    {proxima?._ubic.fecha ? ` · próx. ${fmt(proxima._ubic.fecha)}` : ""}
                  </div>
                  {activa && (
                    <div className="mt-2" onClick={(e) => e.stopPropagation()}>
                      <Detalle
                        f={f}
                        resumen={resumen}
                        corteDe={corteDe}
                        nombreOficina={nombreOficina}
                        linkCorte={linkCorte}
                        estadoPoliza={estadoPoliza}
                        compacto
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {q.length >= 3 && !cargando && polizas.length === 0 && (
            <div className="px-4 py-6 text-sm text-gray-400">No se encontró ninguna póliza.</div>
          )}
        </div>

        {/* ── Card lateral (xl) ── */}
        <div className="hidden xl:block xl:sticky xl:top-3">
          {sel ? (
            <Detalle
              f={sel}
              resumen={resumen}
              corteDe={corteDe}
              nombreOficina={nombreOficina}
              linkCorte={linkCorte}
              estadoPoliza={estadoPoliza}
            />
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-400">
              Elige una póliza para ver sus cuotas.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Detalle({ f, resumen, corteDe, nombreOficina, linkCorte, estadoPoliza, compacto }) {
  const { p, oficinaCorte } = f;
  const { cuotas } = resumen(f);
  const corteRegistro = corteDe(oficinaCorte, p.fecha_corte);
  const delegada = oficinaCorte !== p.oficina_id;

  return (
    <div className={compacto ? "" : "bg-white rounded-xl border border-gray-200 overflow-hidden"}>
      {!compacto && (
        <div className="px-4 py-3 border-b border-gray-100">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono font-bold text-[#1447e6] truncate">
              {p.numero_poliza || p.folio || "—"}
            </span>
            <Badge meta={estadoPoliza(p)} />
          </div>
          <div className="text-xs text-gray-600 truncate">
            {p.aseguradora} · {p.asegurado_nombre || "—"}
          </div>
          <div className="text-xs text-gray-400 truncate">
            {p.forma_pago || "—"} · Vigencia {fmt(p.vigencia_inicio)} – {fmt(p.vigencia_fin)} ·{" "}
            {p.vendedor_nombre || "sin vendedor"}
          </div>
        </div>
      )}

      {/* Corte donde se registró */}
      <div className={`flex items-center justify-between gap-2 ${compacto ? "py-1.5" : "px-4 py-2.5 bg-gray-50/60 border-b border-gray-100"}`}>
        <div className="min-w-0 text-xs">
          <span className="text-gray-500">Registrada en el corte del </span>
          <strong className="text-gray-800">{fmt(p.fecha_corte)}</strong>
          <span className="text-gray-400">
            {" "}· {nombreOficina(oficinaCorte)}
            {delegada ? ` (corte de ${nombreOficina(p.oficina_id)})` : ""}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge meta={estadoCorte(corteRegistro, p.fecha_corte, HOY)} />
          {p.fecha_corte && p.fecha_corte <= HOY && (
            <Link to={linkCorte(oficinaCorte, p.fecha_corte, p.id)} className="text-xs font-semibold text-[#1447e6] hover:underline">
              Ver corte
            </Link>
          )}
        </div>
      </div>

      {/* Cuotas */}
      <div className="divide-y divide-gray-50">
        {cuotas.map((c) => {
          const u = c._ubic;
          const lugar = LUGAR_META[u.lugar];
          const corte = u.fecha ? corteDe(oficinaCorte, u.fecha) : null;
          const conCorte = u.fecha && (u.lugar === "CORTE" || u.lugar === "PAGOS");
          return (
            <div key={c.id} className={`flex gap-3 py-1.5 text-xs ${compacto ? "" : "px-4"}`}>
              <span className="w-5 shrink-0 font-bold text-gray-500">{c.num_cuota ?? 1}</span>
              <span className="w-[72px] shrink-0 text-right tabular-nums text-gray-700">{$(c._info.primaTotal)}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`font-semibold ${lugar.cls}`}>
                    {u.fecha ? `${lugar.label} ${fmt(u.fecha)}` : lugar.corto}
                  </span>
                  {conCorte && <Badge meta={estadoCorte(corte, u.fecha, HOY)} />}
                  {conCorte && u.fecha <= HOY && (
                    <Link to={linkCorte(oficinaCorte, u.fecha, p.id)} className="ml-auto font-semibold text-[#1447e6] hover:underline">
                      Ver
                    </Link>
                  )}
                </div>
                {u.texto && (
                  <div className="text-gray-500 leading-snug">
                    {u.texto}
                    {u.nota ? ` · ${u.nota}` : ""}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

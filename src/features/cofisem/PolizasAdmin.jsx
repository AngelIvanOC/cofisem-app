// /polizas para ANALISTA y ADMINISTRACION (el operador ve PoliciasDia.jsx en
// la misma ruta). Todas las pólizas COFISEM de todas las oficinas, con
// buscador y filtros (día de corte, oficina, aseguradora, vendedor,
// estado), paginadas en el servidor. Al picar un renglón se abre el
// detalle: datos de la póliza, corte en que se registró y dónde está cada
// cuota (regla en ubicacionCuota.js). Solo lectura.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Loader2, X, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "../../supabaseClient";
import { fetchOficinas, oficinaDeCorte } from "../../services/oficinasCorte";
import {
  cuotasDePoliza,
  polizaCancelada,
  etiquetaCancelada,
  ESTATUS_GAMAN_CANCELADA,
} from "../pagos/cuotasCofisem";
import { ubicacionCuota, ajustarPorCorteCerrado, estadoCorte } from "./ubicacionCuota";
import { hoyISO } from "../../utils/fecha";

const HOY = hoyISO();
const POR_PAGINA = 25;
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
  vendedor_id, placas, num_serie, telefono, forma_pago, cobertura, fecha_corte,
  fecha_emision, vigencia_inicio, vigencia_fin, prima_anual, prima_primer_pago,
  prima_primer_pago_neta, efectivo, cheque, tdc, pol_pend_pago,
  comprobante_cheque_url, comprobante_tdc_url, registro_parcial,
  num_cuota_pago, poliza_id, poliza_gaman_estatus, oficina_id, completado,
  cancelada, perdida,
  pagos_cofisem(*, pago_gaman:pagos(monto, estatus, fecha_pago, fecha_vencimiento))
`;

const CAMPOS_BUSQUEDA = ["numero_poliza", "folio", "asegurado_nombre", "vendedor_nombre", "placas", "num_serie"];
const CANCELADA_GAMAN = `poliza_gaman_estatus.in.(${ESTATUS_GAMAN_CANCELADA.join(",")})`;

const LUGAR_META = {
  CORTE: { label: "Corte", corto: "En corte", cls: "text-[#1447e6]" },
  PROGRAMADA: { label: "Programada", corto: "Programada", cls: "text-gray-600" },
  PAGOS: { label: "En Pagos · venció", corto: "En Pagos", cls: "text-amber-700" },
  FUERA: { label: "Sin corte", corto: "Sin corte", cls: "text-gray-400" },
};

const FILTROS_VACIOS = { desde: "", hasta: "", oficina: "", aseguradora: "", vendedor: "", estado: "" };

// Quita lo que rompe el filtro .or() de PostgREST.
const limpiar = (s) => s.replace(/[,()*%\\]/g, " ").trim();
const claveCorte = (oficina, fecha) => `${oficina}|${fecha}`;

const CONTROL =
  "min-w-0 px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm text-gray-600 focus:outline-none focus:ring-2 focus:ring-[#1447e6]/15 focus:border-[#1447e6]";

function Badge({ meta }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${meta.cls}`}
    >
      {meta.label}
    </span>
  );
}

function estadoPoliza(p) {
  if (polizaCancelada(p))
    return { label: etiquetaCancelada(p), cls: "bg-red-50 text-red-700 border-red-200" };
  if (p.perdida) return { label: "Perdida", cls: "bg-gray-100 text-gray-500 border-gray-200" };
  return p.completado
    ? { label: "Completa", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" }
    : { label: "Pendiente", cls: "bg-amber-50 text-amber-700 border-amber-200" };
}

export default function PolizasAdmin() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [texto, setTexto] = useState(searchParams.get("q") || "");
  const [filtros, setFiltros] = useState(() =>
    Object.fromEntries(Object.keys(FILTROS_VACIOS).map((k) => [k, searchParams.get(k) || ""])),
  );
  const [pagina, setPagina] = useState(Math.max(0, Number(searchParams.get("pag") || 1) - 1));
  const [oficinas, setOficinas] = useState([]);
  const [aseguradoras, setAseguradoras] = useState([]);
  const [vendedores, setVendedores] = useState([]);
  const [polizas, setPolizas] = useState([]);
  const [total, setTotal] = useState(0);
  const [cortes, setCortes] = useState({});
  const [cargando, setCargando] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [selId, setSelId] = useState(Number(searchParams.get("poliza")) || null);

  // Catálogos de los filtros.
  useEffect(() => {
    fetchOficinas().then(setOficinas).catch((e) => setErrorMsg(e.message));
    supabase
      .from("aseguradoras")
      .select("nombre")
      .order("nombre")
      .then(({ data }) => setAseguradoras((data ?? []).map((a) => a.nombre)));
    supabase
      .from("vendedores")
      .select("id, nombre, apellido")
      .order("nombre")
      .then(({ data }) => setVendedores(data ?? []));
  }, []);

  const q = limpiar(texto);
  const filtrar = (k, v) => {
    setFiltros((f) => ({ ...f, [k]: v }));
    setPagina(0);
  };
  const hayFiltros = q || Object.values(filtros).some(Boolean);

  useEffect(() => {
    let activo = true;
    const t = setTimeout(async () => {
      setCargando(true);
      try {
        let query = supabase
          .from("polizas_cofisem")
          .select(SELECT, { count: "exact" })
          .order("fecha_corte", { ascending: false })
          .order("id", { ascending: false })
          .range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA - 1);

        // Grupos OR (buscador, estado). Si hay más de uno se combinan en un
        // solo and(...) para que PostgREST no reciba dos parámetros "or".
        const grupos = [];
        if (q.length >= 2) {
          // Palabras en cualquier orden intermedio ("jose garcia" encuentra
          // "JOSE LUIS GARCIA") y una letra con acento cuenta como cualquier
          // letra (en la BD los nombres casi siempre van sin acento).
          const like = `%${q.split(/\s+/).map((w) => w.replace(/[áéíóúüñ]/gi, "_")).join("%")}%`;
          grupos.push(CAMPOS_BUSQUEDA.map((c) => `${c}.ilike.${like}`).join(","));
        }
        if (filtros.estado === "CANCELADA") grupos.push(`cancelada.eq.true,${CANCELADA_GAMAN}`);
        if (filtros.estado === "COMPLETA" || filtros.estado === "PENDIENTE") {
          // "not in" deja fuera los NULL: hay que aceptarlos aparte.
          grupos.push(`poliza_gaman_estatus.is.null,poliza_gaman_estatus.not.in.(${ESTATUS_GAMAN_CANCELADA.join(",")})`);
        }
        if (grupos.length === 1) query = query.or(grupos[0]);
        if (grupos.length > 1) query = query.or(`and(${grupos.map((g) => `or(${g})`).join(",")})`);

        if (filtros.desde) query = query.gte("fecha_corte", filtros.desde);
        if (filtros.hasta) query = query.lte("fecha_corte", filtros.hasta);
        if (filtros.oficina) query = query.eq("oficina_id", Number(filtros.oficina));
        if (filtros.aseguradora) query = query.eq("aseguradora", filtros.aseguradora);
        if (filtros.vendedor) query = query.eq("vendedor_id", Number(filtros.vendedor));
        if (filtros.estado === "COMPLETA" || filtros.estado === "PENDIENTE") {
          query = query.eq("completado", filtros.estado === "COMPLETA").eq("cancelada", false);
        }

        const { data, error, count } = await query;
        if (error) throw error;
        if (!activo) return;
        setPolizas(data ?? []);
        setTotal(count ?? 0);
        setErrorMsg(null);
      } catch (e) {
        if (activo) setErrorMsg(e.message);
      } finally {
        if (activo) setCargando(false);
      }
    }, 300);
    return () => {
      activo = false;
      clearTimeout(t);
    };
  }, [q, filtros, pagina]);

  // Búsqueda, filtros, página y póliza abierta en la URL, para volver igual
  // desde "Ver" (corte).
  useEffect(() => {
    const p = {};
    if (texto) p.q = texto;
    for (const [k, v] of Object.entries(filtros)) if (v) p[k] = v;
    if (pagina) p.pag = String(pagina + 1);
    if (selId) p.poliza = String(selId);
    setSearchParams(p, { replace: true });
  }, [texto, filtros, pagina, selId, setSearchParams]);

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

  // Estado de los cortes que aparecen en la página (registro y cuotas).
  useEffect(() => {
    const pares = [];
    for (const f of filas) {
      if (f.p.fecha_corte) pares.push([f.oficinaCorte, f.p.fecha_corte]);
      for (const c of f.cuotas) if (c._ubic.fecha) pares.push([f.oficinaCorte, c._ubic.fecha]);
    }
    if (pares.length === 0) return;
    const fechas = [...new Set(pares.map(([, d]) => d))];
    const ofis = [...new Set(pares.map(([o]) => o))];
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
  const cuotasDe = (f) =>
    f.cuotas.map((c) => ({
      ...c,
      _ubic: ajustarPorCorteCerrado(c._ubic, corteDe(f.oficinaCorte, c._ubic.fecha)),
    }));
  const linkCorte = (oficina, fecha) =>
    `/corte/ver?oficina=${oficina}&fecha=${fecha}&desde=polizas&volver=${encodeURIComponent(searchParams.toString())}`;

  const sel = filas.find((f) => f.p.id === selId) ?? null;
  const desde = total === 0 ? 0 : pagina * POR_PAGINA + 1;
  const hasta = Math.min(total, (pagina + 1) * POR_PAGINA);
  const ultimaPagina = Math.max(0, Math.ceil(total / POR_PAGINA) - 1);

  const detalleProps = { corteDe, cuotasDe, nombreOficina, linkCorte, onCerrar: () => setSelId(null) };

  return (
    <div className="p-3 sm:p-4 lg:p-6 min-h-full bg-gray-50 space-y-3">
      <div className="flex items-baseline gap-3">
        <h1 className="text-xl lg:text-2xl font-bold text-[#1447e6]">Pólizas</h1>
        <span className="text-xs text-gray-400">Todas las oficinas</span>
      </div>

      {/* Filtros: buscador + rango de días de corte; abajo los 4 catálogos. */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setPagina(0);
            }}
            placeholder="Buscar póliza, folio, asegurado, vendedor, placas o serie…"
            className={`${CONTROL} basis-full sm:basis-auto sm:flex-1`}
          />
          <div className="flex items-center gap-1.5 basis-full sm:basis-auto">
            <span className="text-xs text-gray-400 shrink-0">Corte</span>
            <input
              type="date"
              value={filtros.desde}
              max={filtros.hasta || undefined}
              onChange={(e) => filtrar("desde", e.target.value)}
              title="Día de corte desde"
              className={`${CONTROL} flex-1 w-0 sm:w-auto sm:flex-none`}
            />
            <span className="text-xs text-gray-400">a</span>
            <input
              type="date"
              value={filtros.hasta}
              min={filtros.desde || undefined}
              onChange={(e) => filtrar("hasta", e.target.value)}
              title="Día de corte hasta"
              className={`${CONTROL} flex-1 w-0 sm:w-auto sm:flex-none`}
            />
          </div>
          {hayFiltros && (
            <button
              type="button"
              onClick={() => {
                setTexto("");
                setFiltros(FILTROS_VACIOS);
                setPagina(0);
              }}
              className="px-1 text-sm font-semibold text-gray-500 hover:text-[#1447e6]"
            >
              Limpiar
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <select value={filtros.oficina} onChange={(e) => filtrar("oficina", e.target.value)} className={CONTROL}>
            <option value="">Todas las oficinas</option>
            {oficinas.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre.replace(/^COFISEM\s+/i, "")}
              </option>
            ))}
          </select>
          <select value={filtros.aseguradora} onChange={(e) => filtrar("aseguradora", e.target.value)} className={CONTROL}>
            <option value="">Todas las aseguradoras</option>
            {aseguradoras.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <select value={filtros.vendedor} onChange={(e) => filtrar("vendedor", e.target.value)} className={CONTROL}>
            <option value="">Todos los vendedores</option>
            {vendedores.map((v) => (
              <option key={v.id} value={v.id}>
                {[v.nombre, v.apellido].filter(Boolean).join(" ")}
              </option>
            ))}
          </select>
          <select value={filtros.estado} onChange={(e) => filtrar("estado", e.target.value)} className={CONTROL}>
            <option value="">Todos los estados</option>
            <option value="COMPLETA">Completas</option>
            <option value="PENDIENTE">Pendientes</option>
            <option value="CANCELADA">Canceladas</option>
          </select>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-2.5 text-sm text-red-700">{errorMsg}</div>
      )}

      <div className={`grid gap-3 items-start ${sel ? "xl:grid-cols-[minmax(0,1fr)_420px]" : ""}`}>
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {/* Tabla (lg+) */}
          <table className="hidden lg:table w-full text-sm table-fixed">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-gray-400 border-b border-gray-100">
                <th className="px-4 py-2.5 w-[24%]">Póliza</th>
                <th className="px-3 py-2.5">Asegurado</th>
                {!sel && <th className="px-3 py-2.5 w-[13%]">Oficina</th>}
                <th className="px-3 py-2.5 w-[14%] whitespace-nowrap">Día de corte</th>
                {!sel && <th className="px-3 py-2.5 w-[11%]">Forma de pago</th>}
                <th className="px-3 py-2.5 w-[9%]">Cuotas</th>
                <th className="px-3 py-2.5 w-[104px]">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filas.map((f) => {
                const cuotas = cuotasDe(f);
                const cobradas = cuotas.filter((c) => c._info.bucket !== "PENDIENTE").length;
                const activa = f.p.id === selId;
                return (
                  <tr
                    key={f.p.id}
                    onClick={() => setSelId(activa ? null : f.p.id)}
                    className={`cursor-pointer transition-colors ${activa ? "bg-[#1447e6]/5" : "hover:bg-gray-50"}`}
                  >
                    <td className={`px-4 py-2 ${activa ? "shadow-[inset_3px_0_0_#1447e6]" : ""}`}>
                      <div className="font-mono font-bold text-[#1447e6] truncate">{f.p.numero_poliza || f.p.folio || "—"}</div>
                      <div className="text-xs text-gray-400 truncate">{f.p.aseguradora || "—"}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-gray-700 truncate" title={f.p.asegurado_nombre || ""}>{f.p.asegurado_nombre || "—"}</div>
                      <div className="text-xs text-gray-400 truncate">{f.p.vendedor_nombre || "—"}</div>
                    </td>
                    {!sel && <td className="px-3 py-2 text-gray-500 truncate">{nombreOficina(f.p.oficina_id)}</td>}
                    <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{fmt(f.p.fecha_corte)}</td>
                    {!sel && <td className="px-3 py-2 text-gray-500 truncate">{f.p.forma_pago || "—"}</td>}
                    <td className="px-3 py-2 text-gray-700 tabular-nums">
                      {cobradas}/{cuotas.length}
                    </td>
                    <td className="px-3 py-2">
                      <Badge meta={estadoPoliza(f.p)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Lista (celular / tablet) */}
          <div className="lg:hidden divide-y divide-gray-100">
            {filas.map((f) => {
              const cuotas = cuotasDe(f);
              const cobradas = cuotas.filter((c) => c._info.bucket !== "PENDIENTE").length;
              return (
                <button
                  key={f.p.id}
                  type="button"
                  onClick={() => setSelId(f.p.id)}
                  className="w-full text-left px-4 py-2.5 hover:bg-gray-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#1447e6] truncate">{f.p.numero_poliza || f.p.folio || "—"}</span>
                    <Badge meta={estadoPoliza(f.p)} />
                  </div>
                  <div className="text-sm text-gray-700 truncate">{f.p.asegurado_nombre || "—"}</div>
                  <div className="text-xs text-gray-400 truncate">
                    {f.p.aseguradora} · {nombreOficina(f.p.oficina_id)} · {fmt(f.p.fecha_corte)} · {cobradas}/{cuotas.length} cuotas
                  </div>
                </button>
              );
            })}
          </div>

          {!cargando && filas.length === 0 && (
            <div className="px-4 py-6 text-sm text-gray-400">No hay pólizas con estos filtros.</div>
          )}

          {/* Pie: conteo + paginación */}
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-gray-100 text-xs text-gray-500">
            <span className="flex items-center gap-2">
              {cargando && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1447e6]" />}
              {desde}–{hasta} de <strong className="text-gray-700">{total.toLocaleString("es-MX")}</strong>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={pagina === 0}
                onClick={() => setPagina((p) => p - 1)}
                className="p-1.5 rounded-md hover:bg-gray-100 disabled:opacity-30"
                aria-label="Página anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="tabular-nums">
                {pagina + 1} / {ultimaPagina + 1}
              </span>
              <button
                type="button"
                disabled={pagina >= ultimaPagina}
                onClick={() => setPagina((p) => p + 1)}
                className="p-1.5 rounded-md hover:bg-gray-100 disabled:opacity-30"
                aria-label="Página siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Detalle: card lateral en xl */}
        {sel && (
          <div className="hidden xl:block sticky top-3">
            <Detalle f={sel} {...detalleProps} />
          </div>
        )}
      </div>

      {/* Detalle: panel deslizable abajo de xl */}
      {sel && (
        <div className="xl:hidden fixed inset-0 z-40 flex justify-end">
          <div className="absolute inset-0 bg-black/30" onClick={() => setSelId(null)} />
          <div className="relative w-full sm:max-w-md h-full overflow-y-auto bg-white shadow-xl">
            <Detalle f={sel} {...detalleProps} plano />
          </div>
        </div>
      )}
    </div>
  );
}

function Dato({ label, children, span }) {
  return (
    <div className={`min-w-0 ${span ? "col-span-2" : ""}`}>
      <div className="text-[10px] uppercase tracking-wide text-gray-400">{label}</div>
      <div className="text-xs text-gray-700 truncate" title={typeof children === "string" ? children : undefined}>
        {children || "—"}
      </div>
    </div>
  );
}

function Detalle({ f, corteDe, cuotasDe, nombreOficina, linkCorte, onCerrar, plano }) {
  const { p, oficinaCorte } = f;
  const cuotas = cuotasDe(f);
  const corteRegistro = corteDe(oficinaCorte, p.fecha_corte);
  const delegada = oficinaCorte !== p.oficina_id;

  return (
    <div className={plano ? "" : "bg-white rounded-xl border border-gray-200 overflow-hidden"}>
      {/* Encabezado */}
      <div className="px-4 pt-3 pb-2.5 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <span className="font-mono font-bold text-[#1447e6] truncate">{p.numero_poliza || p.folio || "—"}</span>
          <Badge meta={estadoPoliza(p)} />
          <button
            type="button"
            onClick={onCerrar}
            className="ml-auto p-1 -mr-1 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-100"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="text-sm text-gray-700 truncate">{p.asegurado_nombre || "—"}</div>
      </div>

      {/* Datos */}
      <div className="grid grid-cols-3 gap-x-3 gap-y-2 px-4 py-2.5 border-b border-gray-100">
        <Dato label="Aseguradora">{p.aseguradora}</Dato>
        <Dato label="Oficina">{nombreOficina(p.oficina_id)}</Dato>
        <Dato label="Folio">{p.folio}</Dato>
        <Dato label="Forma de pago">{p.forma_pago}</Dato>
        <Dato label="Prima anual">{p.prima_anual != null ? $(p.prima_anual) : null}</Dato>
        <Dato label="Primer pago">{p.prima_primer_pago != null ? $(p.prima_primer_pago) : null}</Dato>
        <Dato label="Vigencia" span>
          {p.vigencia_inicio ? `${fmt(p.vigencia_inicio)} – ${fmt(p.vigencia_fin)}` : null}
        </Dato>
        <Dato label="Placas">{p.placas}</Dato>
        <Dato label="Vendedor" span>{p.vendedor_nombre}</Dato>
        <Dato label="Serie">{p.num_serie}</Dato>
      </div>

      {/* Corte donde se registró */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-gray-100 text-xs">
        <span className="text-gray-500">Registrada en el corte del</span>
        <strong className="text-gray-800">{fmt(p.fecha_corte)}</strong>
        <Badge meta={estadoCorte(corteRegistro, p.fecha_corte, HOY)} />
        <span className="ml-auto w-6 shrink-0 text-right">
          {p.fecha_corte && p.fecha_corte <= HOY && (
            <Link to={linkCorte(oficinaCorte, p.fecha_corte)} className="font-semibold text-[#1447e6] hover:underline">
              Ver
            </Link>
          )}
        </span>
      </div>
      {delegada && (
        <div className="px-4 pt-1.5 text-[11px] text-gray-400">
          El corte de {nombreOficina(p.oficina_id)} lo hace {nombreOficina(oficinaCorte)}.
        </div>
      )}

      {/* Cuotas */}
      <div className="px-4 pt-2.5 pb-1 text-[10px] uppercase tracking-wide text-gray-400">Cuotas</div>
      <div className="divide-y divide-gray-50 pb-1">
        {cuotas.map((c) => {
          const u = c._ubic;
          const lugar = LUGAR_META[u.lugar];
          const corte = u.fecha ? corteDe(oficinaCorte, u.fecha) : null;
          const conCorte = u.fecha && (u.lugar === "CORTE" || u.lugar === "PAGOS");
          return (
            <div key={c.id} className="flex gap-3 px-4 py-1.5 text-xs">
              <span className="w-5 shrink-0 font-bold text-gray-500">{c.num_cuota ?? 1}</span>
              <span className="w-[66px] shrink-0 text-right tabular-nums text-gray-700">{$(c._info.primaTotal)}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`font-semibold ${lugar.cls}`}>
                    {u.fecha ? `${lugar.label} ${fmt(u.fecha)}` : lugar.corto}
                  </span>
                  {conCorte && <Badge meta={estadoCorte(corte, u.fecha, HOY)} />}
                </div>
                {u.texto && (
                  <div className="text-gray-500 leading-snug">
                    {u.texto}
                    {u.nota ? ` · ${u.nota}` : ""}
                  </div>
                )}
              </div>
              <span className="w-6 shrink-0 text-right">
                {conCorte && u.fecha <= HOY && (
                  <Link to={linkCorte(oficinaCorte, u.fecha)} className="font-semibold text-[#1447e6] hover:underline">
                    Ver
                  </Link>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

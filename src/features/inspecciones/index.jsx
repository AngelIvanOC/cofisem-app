// ============================================================
// Inspecciones — autoinspección vehicular remota (vista del agente)
// Operador / Ventas / Administración generan. El operador ve las de su
// oficina; Administración, Analista y Supervisor ven todas; Ventas solo
// las suyas (la RLS hace el filtro, ver supabase/inspecciones.sql).
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx-js-style";
import { Camera, Plus, Search, Loader2, FileSpreadsheet, Images, Eye } from "lucide-react";
import {
  ESTATUS,
  fetchAseguradorasInspeccion,
  fetchInspecciones,
  fmtFechaHora,
  informePendiente,
  suscribirInspecciones,
} from "../../services/inspecciones";
import { BadgeEstatus, Avance, NumPoliza } from "./shared";
import { fetchOficinas } from "../../services/oficinasCorte";
import { nombreAgente, nombreOficina, TIPO_LABEL } from "./utils";
import NuevaInspeccionModal from "./NuevaInspeccionModal";
import DetalleInspeccion from "./DetalleInspeccion";
import AccionesInspeccion from "./AccionesInspeccion";

const ROLES_CREAN = ["OPERADOR", "VENTAS", "ADMINISTRACION"];
const ROLES_VEN_TODAS = ["ADMINISTRACION", "ANALISTA", "SUPERVISOR_SINIESTROS"];

const isoLocal = (d) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

export default function Inspecciones({ usuario, rolNombre }) {
  const hoy = new Date();
  const [filtros, setFiltros] = useState({
    desde: isoLocal(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 30)),
    hasta: isoLocal(hoy),
    estatus: "",
    aseguradoraId: "",
    oficinaId: "",
    busqueda: "",
  });
  const [busquedaTxt, setBusquedaTxt] = useState("");
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [aseguradoras, setAseguradoras] = useState([]);
  const [oficinas, setOficinas] = useState([]);
  const [nueva, setNueva] = useState(false);
  const [detalleId, setDetalleId] = useState(null);

  const puedeCrear = ROLES_CREAN.includes(rolNombre);
  const veTodas = ROLES_VEN_TODAS.includes(rolNombre);
  // Al operador le salen también las de sus compañeros: hay que ver de quién es cada una.
  const veAgente = veTodas || rolNombre === "OPERADOR";
  const alcance = veTodas
    ? "de todas las oficinas"
    : rolNombre === "OPERADOR" && usuario?.oficinas?.nombre
      ? `de la oficina ${nombreOficina(usuario)}`
      : "de tus clientes";
  const puedeGestionar = (i) => i.agente_id === usuario?.id || rolNombre === "ADMINISTRACION";
  // El número de póliza también lo corrigen sus compañeros de oficina.
  const puedeAsignar = (i) =>
    puedeGestionar(i) || (rolNombre === "OPERADOR" && i.oficina_id != null && i.oficina_id === usuario?.oficina_id);

  const filtrosRef = useRef(filtros);
  useEffect(() => {
    filtrosRef.current = filtros;
  }, [filtros]);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      setLista(await fetchInspecciones(filtrosRef.current));
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [filtros, cargar]);

  useEffect(() => {
    fetchAseguradorasInspeccion().then(setAseguradoras).catch(() => {});
  }, []);

  useEffect(() => {
    if (veTodas) fetchOficinas().then(setOficinas).catch(() => {});
  }, [veTodas]);

  // Búsqueda con pausa para no consultar en cada tecla.
  useEffect(() => {
    const t = setTimeout(() => setFiltros((f) => (f.busqueda === busquedaTxt ? f : { ...f, busqueda: busquedaTxt })), 350);
    return () => clearTimeout(t);
  }, [busquedaTxt]);

  // Avance en vivo: cualquier cambio en inspecciones recarga en silencio.
  useEffect(() => {
    let t = null;
    const off = suscribirInspecciones(() => {
      clearTimeout(t);
      t = setTimeout(() => cargar(true), 400);
    });
    return () => {
      clearTimeout(t);
      off();
    };
  }, [cargar]);

  // Informes que faltan de guardar para la póliza (el celular del cliente no
  // pudo, o cambió el número). De uno en uno y un intento por visita.
  const intentados = useRef(new Set());
  useEffect(() => {
    const faltan = lista.filter(
      (i) => informePendiente(i) && !intentados.current.has(`${i.id}|${i.poliza_numero}`),
    );
    if (!faltan.length) return;
    faltan.forEach((i) => intentados.current.add(`${i.id}|${i.poliza_numero}`));
    (async () => {
      const { asegurarInforme } = await import("../../services/inspeccionPDF");
      for (const i of faltan) {
        await asegurarInforme(i.id).catch((e) => console.warn(`Informe de ${i.ticket}:`, e.message));
      }
      cargar(true);
    })();
  }, [lista, cargar]);

  const kpis = useMemo(() => {
    const c = { total: lista.length };
    for (const k of Object.keys(ESTATUS)) c[k] = lista.filter((i) => i.estatus === k).length;
    return c;
  }, [lista]);

  const detalle = lista.find((i) => i.id === detalleId) ?? null;

  function exportar() {
    const cols = [
      ["Ticket", 12], ["Aseguradora", 14], ["Serie", 22], ["Póliza", 16], ["Tipo", 10],
      ["Cliente", 28], ["Correo", 26], ["Teléfono", 13], ["Agente", 24], ["Oficina", 16],
      ["Registro", 18], ["Vigencia", 18], ["Estatus", 13], ["Fotos", 8], ["Completada", 18],
    ];
    const filas = lista.map((i) => [
      i.ticket, i.aseguradoras?.nombre ?? "", i.serie, i.poliza_numero ?? "", TIPO_LABEL[i.tipo_vehiculo] ?? "",
      i.cliente_nombre, i.cliente_email ?? "", i.cliente_telefono ?? "", nombreAgente(i), nombreOficina(i),
      fmtFechaHora(i.creado_en), fmtFechaHora(i.expira_en), ESTATUS[i.estatus]?.label ?? i.estatus,
      `${i.fotos_tomadas}/${i.fotos_requeridas}`, i.completado_en ? fmtFechaHora(i.completado_en) : "",
    ]);
    const ws = XLSX.utils.aoa_to_sheet([cols.map((c) => c[0]), ...filas]);
    ws["!cols"] = cols.map((c) => ({ wch: c[1] }));
    cols.forEach((_, k) => {
      const ref = XLSX.utils.encode_cell({ r: 0, c: k });
      ws[ref].s = {
        font: { bold: true, color: { rgb: "FFFFFF" } },
        fill: { fgColor: { rgb: "1447E6" } },
        alignment: { horizontal: "center" },
      };
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Inspecciones");
    XLSX.writeFile(wb, `inspecciones_${filtros.desde}_a_${filtros.hasta}.xlsx`);
  }

  const inputCls =
    "px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#1447e6]/20 focus:border-[#1447e6]";

  return (
    <div className="p-3 sm:p-4 lg:p-6 min-h-full bg-gray-50 space-y-3 lg:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-xl lg:text-2xl font-bold text-[#1447e6] flex items-center gap-2">
            <Camera className="w-5 h-5 lg:w-6 lg:h-6" /> Inspecciones
          </h1>
          <p className="text-gray-400 text-xs sm:text-sm mt-0.5">
            Autoinspección remota del vehículo: {puedeCrear ? "genera el link y revisa" : "revisa"} las fotos {alcance}
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            onClick={exportar}
            disabled={!lista.length}
            className="whitespace-nowrap px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 flex items-center gap-2"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Excel
          </button>
          {puedeCrear && (
            <button
              onClick={() => setNueva(true)}
              className="flex-1 sm:flex-none justify-center whitespace-nowrap px-4 py-2.5 rounded-xl bg-[#1447e6] text-white text-sm font-bold hover:bg-[#1039b8] flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> Nueva inspección
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600 ml-3">✕</button>
        </div>
      )}

      {/* En el celular: 3 + 2 tarjetas compactas (sin huecos). */}
      <div className="grid grid-cols-6 lg:grid-cols-5 gap-2 sm:gap-3">
        {[
          ["Total", kpis.total, "text-gray-800", ""],
          ["Pendientes", kpis.pendiente, "text-amber-600", "pendiente"],
          ["En proceso", kpis.en_proceso, "text-blue-600", "en_proceso"],
          ["Inspeccionadas", kpis.inspeccionado, "text-emerald-600", "inspeccionado"],
          ["Expiradas / canceladas", (kpis.expirado ?? 0) + (kpis.cancelado ?? 0), "text-gray-500", null],
        ].map(([label, val, cls, est], i) => (
          <button
            key={label}
            disabled={est === null}
            onClick={() => setFiltros((f) => ({ ...f, estatus: f.estatus === est ? "" : est }))}
            className={`${i < 3 ? "col-span-2" : "col-span-3"} lg:col-span-1 min-w-0 text-left bg-white rounded-2xl border p-3 sm:p-4 transition-colors ${
              est !== null && filtros.estatus === est && est !== "" ? "border-[#1447e6]" : "border-gray-100"
            }`}
          >
            <p className={`text-xl sm:text-2xl font-black tabular-nums ${cls}`}>{val ?? 0}</p>
            <p className="text-[11px] sm:text-xs font-semibold text-gray-600 mt-0.5 truncate">{label}</p>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-3 flex flex-col xl:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className={`${inputCls} w-full pl-9`}
            placeholder="Buscar por serie, póliza, ticket o cliente"
            value={busquedaTxt}
            onChange={(e) => setBusquedaTxt(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 xl:flex gap-2 [&>*]:w-full [&>*]:min-w-0 xl:[&>*]:w-auto">
          <input type="date" className={inputCls} value={filtros.desde} max={filtros.hasta}
            onChange={(e) => setFiltros((f) => ({ ...f, desde: e.target.value }))} />
          <input type="date" className={inputCls} value={filtros.hasta} min={filtros.desde}
            onChange={(e) => setFiltros((f) => ({ ...f, hasta: e.target.value }))} />
          <select className={inputCls} value={filtros.estatus} onChange={(e) => setFiltros((f) => ({ ...f, estatus: e.target.value }))}>
            <option value="">Todos los estatus</option>
            {Object.entries(ESTATUS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <select className={inputCls} value={filtros.aseguradoraId}
            onChange={(e) => setFiltros((f) => ({ ...f, aseguradoraId: e.target.value }))}>
            <option value="">Todas las aseguradoras</option>
            {aseguradoras.map((a) => (
              <option key={a.id} value={a.id}>{a.nombre}</option>
            ))}
          </select>
          {veTodas && (
            <select className={`${inputCls} col-span-2`} value={filtros.oficinaId}
              onChange={(e) => setFiltros((f) => ({ ...f, oficinaId: e.target.value }))}>
              <option value="">Todas las oficinas</option>
              {oficinas.map((o) => (
                <option key={o.id} value={o.id}>{nombreOficina({ oficinas: o })}</option>
              ))}
              <option value="sin">Sin oficina</option>
            </select>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {cargando ? (
          <div className="flex items-center justify-center py-16 gap-2 text-gray-400 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Cargando inspecciones…
          </div>
        ) : !lista.length ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-gray-400">
            <Camera className="w-8 h-8" />
            <span className="text-sm font-semibold">No hay inspecciones con estos filtros.</span>
          </div>
        ) : (
          <>
            {/* Desktop: tabla */}
            <div className="hidden xl:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    {["Ticket", "Cliente", ...(veAgente ? [veTodas ? "Agente / oficina" : "Agente"] : []), "Registro", "Vigencia", "Estatus", "Informe", "Acciones"].map((h) => (
                      <th key={h} className="text-left text-[10px] font-bold text-gray-400 uppercase tracking-wide px-3 py-2.5 whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {lista.map((i) => (
                    <tr key={i.id} className="hover:bg-gray-50/60 cursor-pointer" onClick={() => setDetalleId(i.id)}>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <p className="font-mono font-bold text-[#1447e6]">{i.ticket}</p>
                        <p className="text-[11px] text-gray-400">{i.aseguradoras?.nombre} · <NumPoliza i={i} /></p>
                      </td>
                      <td className="px-3 py-2.5 max-w-[190px]">
                        <p className="text-gray-700 truncate">{i.cliente_nombre}</p>
                        <p className="text-[11px] text-gray-400 font-mono truncate">{i.serie}</p>
                      </td>
                      {veAgente && (
                        <td className="px-3 py-2.5 max-w-[150px]">
                          <p className="text-gray-700 truncate">{nombreAgente(i)}</p>
                          {veTodas && <p className="text-[11px] text-gray-400 truncate">{nombreOficina(i)}</p>}
                        </td>
                      )}
                      <td className="px-3 py-2.5 text-gray-500 min-w-[92px]">{fmtFechaHora(i.creado_en)}</td>
                      <td className="px-3 py-2.5 text-gray-500 min-w-[92px]">{fmtFechaHora(i.expira_en)}</td>
                      <td className="px-3 py-2.5 space-y-1">
                        <BadgeEstatus estatus={i.estatus} />
                        <Avance tomadas={i.fotos_tomadas} requeridas={i.fotos_requeridas} />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {i.estatus === "inspeccionado" ? (
                          <button
                            onClick={(e) => { e.stopPropagation(); setDetalleId(i.id); }}
                            className="px-3 py-1.5 rounded-lg border border-[#1447e6]/20 text-[#1447e6] hover:bg-[#1447e6]/5 text-[11px] font-bold inline-flex items-center gap-1.5"
                          >
                            <Images className="w-3.5 h-3.5" /> Ver informe
                          </button>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1">
                          <button
                            title="Ver detalle"
                            onClick={(e) => { e.stopPropagation(); setDetalleId(i.id); }}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-500 hover:bg-gray-100 hover:text-[#1447e6]"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {puedeGestionar(i) && <AccionesInspeccion inspeccion={i} onCambio={() => cargar(true)} />}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile: tarjetas */}
            <div className="xl:hidden divide-y divide-gray-100 md:divide-y-0 md:grid md:grid-cols-2">
              {lista.map((i) => (
                <div key={i.id} className="p-3.5 space-y-2 md:border-b md:border-gray-100 md:odd:border-r" onClick={() => setDetalleId(i.id)}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-[#1447e6] text-sm">{i.ticket}</p>
                      <p className="text-sm font-semibold text-gray-800 truncate">{i.cliente_nombre}</p>
                      <p className="text-[11px] text-gray-400 font-mono truncate">{i.aseguradoras?.nombre} · <NumPoliza i={i} /> · {i.serie}</p>
                    </div>
                    <BadgeEstatus estatus={i.estatus} />
                  </div>
                  <Avance tomadas={i.fotos_tomadas} requeridas={i.fotos_requeridas} />
                  <div className="flex items-center justify-between flex-wrap gap-x-2 gap-y-1.5 text-[11px] text-gray-400">
                    <span className="min-w-0 truncate">
                      Vence {fmtFechaHora(i.expira_en)}
                      {veTodas && <> · {nombreOficina(i)}</>}
                      {veAgente && <> · {nombreAgente(i)}</>}
                    </span>
                    {puedeGestionar(i) && (
                      <div className="ml-auto" onClick={(e) => e.stopPropagation()}>
                        <AccionesInspeccion inspeccion={i} onCambio={() => cargar(true)} />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {nueva && (
        <NuevaInspeccionModal
          onClose={() => setNueva(false)}
          onCreada={() => cargar(true)}
        />
      )}
      {detalle && (
        <DetalleInspeccion
          inspeccion={detalle}
          puedeGestionar={puedeGestionar(detalle)}
          puedeAsignar={puedeAsignar(detalle)}
          onClose={() => setDetalleId(null)}
          onCambio={() => cargar(true)}
        />
      )}
    </div>
  );
}

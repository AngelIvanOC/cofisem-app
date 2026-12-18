import { useEffect, useState } from "react";
import { Loader2, Copy, Check, MessageCircle, Mail, X } from "lucide-react";
import {
  crearInspeccion,
  fetchAseguradorasInspeccion,
  linkInspeccion,
  mensajeWhatsApp,
  VIGENCIAS,
} from "../../services/inspecciones";
import { linkWhatsApp } from "../../services/renovaciones";
import { TIPOS_VEHICULO } from "../autoinspeccion/angulos";

const VACIO = {
  aseguradora_id: "",
  cliente_nombre: "",
  cliente_email: "",
  cliente_telefono: "",
  serie: "",
  poliza_numero: "",
  vehiculo_descripcion: "",
  tipo_vehiculo: "auto",
  vigencia_horas: 72,
};

const MOTIVO_CORREO = {
  sin_correo: "No se capturó correo del cliente.",
  sin_proveedor: "El envío de correo aún no está configurado.",
  error_proveedor: "El proveedor de correo rechazó el envío.",
};

export default function NuevaInspeccionModal({ onClose, onCreada }) {
  const [form, setForm] = useState(VACIO);
  const [aseguradoras, setAseguradoras] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    fetchAseguradorasInspeccion()
      .then(setAseguradoras)
      .catch((e) => setError(e.message));
  }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const serieLimpia = form.serie.replace(/\s/g, "").toUpperCase();
  const tel = form.cliente_telefono.replace(/\D/g, "");
  const emailOk = !form.cliente_email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.cliente_email.trim());
  const valido =
    form.aseguradora_id &&
    form.cliente_nombre.trim().length >= 3 &&
    serieLimpia.length >= 5 &&
    emailOk &&
    (form.cliente_email.trim() || tel.length >= 10) &&
    (!tel || tel.length >= 10);

  async function guardar(e) {
    e.preventDefault();
    if (!valido || guardando) return;
    setGuardando(true);
    setError(null);
    try {
      const r = await crearInspeccion({
        ...form,
        serie: serieLimpia,
        cliente_telefono: tel,
        aseguradora_id: Number(form.aseguradora_id),
        vigencia_horas: Number(form.vigencia_horas),
      });
      setResultado(r);
      onCreada?.(r.inspeccion);
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  async function copiar(link) {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* el navegador no dio permiso */
    }
  }

  const input =
    "w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#1447e6]/20 focus:border-[#1447e6]";
  const label = "block text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-1";

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 sm:p-4" onClick={onClose}>
      <div
        className="bg-white w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[96dvh] sm:max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          <div>
            <p className="text-sm font-bold text-[#1447e6]">Nueva inspección</p>
            <p className="text-xs text-gray-400 mt-0.5">Genera el link de autoinspección para el cliente</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center text-gray-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        {resultado ? (
          <ResultadoCreacion resultado={resultado} copiado={copiado} onCopiar={copiar} onClose={onClose} />
        ) : (
          <form onSubmit={guardar} className="p-4 sm:p-6 space-y-4">
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">{error}</div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={label}>Aseguradora *</label>
                <select className={input} value={form.aseguradora_id} onChange={set("aseguradora_id")} required>
                  <option value="">Selecciona…</option>
                  {aseguradoras.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={label}>Tipo de vehículo *</label>
                <div className="grid grid-cols-3 gap-1 bg-gray-100 p-1 rounded-xl">
                  {TIPOS_VEHICULO.map((t) => (
                    <button
                      type="button"
                      key={t.value}
                      onClick={() => setForm((f) => ({ ...f, tipo_vehiculo: t.value }))}
                      className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                        form.tipo_vehiculo === t.value ? "bg-white text-[#1447e6] shadow-sm" : "text-gray-500"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className={label}>Nombre del cliente *</label>
              <input className={input} value={form.cliente_nombre} onChange={set("cliente_nombre")} placeholder="Nombre completo" required />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={label}>Correo</label>
                <input
                  type="email"
                  className={`${input} ${emailOk ? "" : "border-red-300"}`}
                  value={form.cliente_email}
                  onChange={set("cliente_email")}
                  placeholder="cliente@correo.com"
                />
              </div>
              <div>
                <label className={label}>Teléfono (WhatsApp)</label>
                <input
                  inputMode="tel"
                  className={input}
                  value={form.cliente_telefono}
                  onChange={set("cliente_telefono")}
                  placeholder="10 dígitos"
                />
              </div>
            </div>
            <p className="text-[11px] text-gray-400 -mt-2">Captura al menos el correo o el teléfono para poder enviarle el link.</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={label}>Número de serie (VIN) *</label>
                <input
                  className={`${input} font-mono uppercase`}
                  value={form.serie}
                  onChange={set("serie")}
                  placeholder="17 caracteres"
                  maxLength={25}
                  required
                />
              </div>
              <div>
                <label className={label}>Póliza (opcional)</label>
                <input className={input} value={form.poliza_numero} onChange={set("poliza_numero")} placeholder="Número de póliza" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={label}>Vehículo (opcional)</label>
                <input
                  className={input}
                  value={form.vehiculo_descripcion}
                  onChange={set("vehiculo_descripcion")}
                  placeholder="Marca, modelo y año"
                />
              </div>
              <div>
                <label className={label}>Vigencia del link</label>
                <select className={input} value={form.vigencia_horas} onChange={set("vigencia_horas")}>
                  {VIGENCIAS.map((v) => (
                    <option key={v.horas} value={v.horas}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!valido || guardando}
                className="px-5 py-2.5 rounded-xl bg-[#1447e6] text-white text-sm font-bold hover:bg-[#1039b8] disabled:opacity-40 flex items-center justify-center gap-2"
              >
                {guardando && <Loader2 className="w-4 h-4 animate-spin" />}
                Generar link
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function ResultadoCreacion({ resultado, copiado, onCopiar, onClose }) {
  const i = resultado.inspeccion;
  const link = resultado.link || linkInspeccion(i.token);
  const wa = linkWhatsApp(i.cliente_telefono, mensajeWhatsApp(i));
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="text-center">
        <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-2">
          <Check className="w-6 h-6" />
        </div>
        <p className="font-bold text-gray-800">Inspección {i.ticket} creada</p>
        <p className="text-xs text-gray-400 mt-0.5">{i.cliente_nombre} · {i.serie}</p>
      </div>

      <div
        className={`flex items-start gap-2 rounded-xl px-4 py-3 text-xs ${
          resultado.correo?.enviado ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
        }`}
      >
        <Mail className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          {resultado.correo?.enviado
            ? `Se envió el correo a ${i.cliente_email}.`
            : `${MOTIVO_CORREO[resultado.correo?.motivo] ?? "No se envió el correo."} Comparte el link por WhatsApp o cópialo.`}
        </span>
      </div>

      <div className="flex items-center gap-2 bg-gray-50 border border-gray-100 rounded-xl p-2">
        <span className="flex-1 text-xs font-mono text-gray-600 truncate px-2">{link}</span>
        <button
          onClick={() => onCopiar(link)}
          className="px-3 py-2 rounded-lg bg-white border border-gray-200 text-xs font-bold text-gray-700 flex items-center gap-1.5 shrink-0"
        >
          {copiado ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          {copiado ? "Copiado" : "Copiar"}
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        {wa && (
          <a
            href={wa}
            target="_blank"
            rel="noreferrer"
            className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-emerald-700"
          >
            <MessageCircle className="w-4 h-4" /> Enviar por WhatsApp
          </a>
        )}
        <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50">
          Listo
        </button>
      </div>
    </div>
  );
}

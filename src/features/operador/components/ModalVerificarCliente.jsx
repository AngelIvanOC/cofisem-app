import { useState } from "react";
import { Check, Loader2, UserCheck } from "lucide-react";
import { actualizarDatosContactoCliente } from "../../../services/clientes";

// Aviso al iniciar una renovación (paso 1): pide revisar RFC, CURP y teléfono
// del cliente para ir actualizando la cartera. Nombre y número de serie son
// solo de referencia. No bloquea: se puede continuar sin cambios.

const RFC_RE = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
const CURP_RE = /^[A-Z][AEIOUX][A-Z]{2}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/;
const TEL_RE = /^\d{10}$/;

const CAMPOS = [
  {
    k: "rfc",
    label: "RFC",
    maxLength: 13,
    limpiar: (v) => v.toUpperCase().replace(/\s/g, ""),
    valido: (v) => RFC_RE.test(v),
    error: "12 o 13 caracteres, con homoclave",
  },
  {
    k: "curp",
    label: "CURP",
    maxLength: 18,
    limpiar: (v) => v.toUpperCase().replace(/\s/g, ""),
    valido: (v) => CURP_RE.test(v),
    error: "Debe tener 18 caracteres",
  },
  {
    k: "telefono",
    label: "Teléfono",
    maxLength: 10,
    inputMode: "numeric",
    limpiar: (v) => v.replace(/\D/g, ""),
    valido: (v) => TEL_RE.test(v),
    error: "Debe tener 10 dígitos",
  },
];

const iniciales = (nombre) =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("");

// Indicador junto a la etiqueta: punto ámbar = falta en la BD y sigue vacío;
// palomita verde = dato nuevo o corregido con formato válido.
function CampoDato({ campo, value, original, error, onChange }) {
  const pendiente = !original && !value;
  const listo = !error && value && value !== original && campo.valido(value);
  return (
    <div>
      <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 mb-1.5">
        {campo.label}
        {pendiente && (
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title="Sin capturar" />
        )}
        {listo && <Check className="w-3.5 h-3.5 text-emerald-500" strokeWidth={3} />}
      </label>
      <input
        value={value}
        onChange={(e) => onChange(campo.limpiar(e.target.value))}
        placeholder="Sin datos aún"
        inputMode={campo.inputMode}
        maxLength={campo.maxLength}
        className={
          "w-full px-3 py-2.5 rounded-xl border bg-white text-sm font-medium tracking-wide text-[#13193a] placeholder:font-normal placeholder:tracking-normal placeholder-gray-300 focus:outline-none focus:ring-2 transition-all " +
          (error
            ? "border-red-300 focus:ring-red-100 focus:border-red-400"
            : "border-gray-200 focus:ring-[#13193a]/15 focus:border-[#13193a]")
        }
      />
      {error && <p className="text-[11px] text-red-500 mt-1">{error}</p>}
    </div>
  );
}

export default function ModalVerificarCliente({ cliente, serie, onClose, onActualizado }) {
  const inicial = {
    rfc: cliente?.rfc ?? "",
    curp: cliente?.curp ?? "",
    telefono: cliente?.telefono ?? "",
  };
  const [form, setForm] = useState(inicial);
  const [saving, setSaving] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState("");

  const cambios = Object.fromEntries(
    CAMPOS.map((c) => c.k)
      .filter((k) => form[k].trim() !== inicial[k].trim())
      .map((k) => [k, form[k]]),
  );
  const hayCambios = Object.keys(cambios).length > 0;
  // Solo se valida lo que se modificó: un dato viejo con formato raro no
  // debe impedir guardar, por ejemplo, un teléfono nuevo.
  const errores = Object.fromEntries(
    CAMPOS.filter((c) => cambios[c.k] && !c.valido(cambios[c.k])).map((c) => [
      c.k,
      c.error,
    ]),
  );
  const hayErrores = Object.keys(errores).length > 0;
  const faltantes = CAMPOS.filter((c) => !form[c.k]).length;
  const nombre = `${cliente?.nombre ?? ""} ${cliente?.apellido ?? ""}`.trim();

  const guardar = async () => {
    if (!hayCambios || hayErrores) return;
    setSaving(true);
    setErrorGuardar("");
    try {
      const data = await actualizarDatosContactoCliente(cliente.id, cambios);
      onActualizado?.(data);
      onClose();
    } catch (e) {
      setErrorGuardar("No se pudieron guardar los datos: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backdropFilter: "blur(8px)", backgroundColor: "rgba(10,15,40,0.5)" }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        {/* Encabezado */}
        <div className="px-6 pt-6 pb-5">
          <div className="w-10 h-10 rounded-xl bg-[#13193a]/5 flex items-center justify-center mb-4">
            <UserCheck className="w-5 h-5 text-[#13193a]" />
          </div>
          <h2 className="text-lg font-bold text-[#13193a] leading-tight">
            Confirma los datos del cliente
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            {faltantes > 0 ? (
              <>
                Antes de renovar, revisa sus datos.{" "}
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  {faltantes === 1 ? "Falta 1 dato" : `Faltan ${faltantes} datos`}.
                </span>
              </>
            ) : (
              "Antes de renovar, revisa que sus datos sigan vigentes."
            )}
          </p>
        </div>

        {/* Referencia (solo lectura) */}
        <div className="mx-6 flex items-center gap-3 rounded-xl bg-gray-50 px-4 py-3">
          <div className="w-9 h-9 rounded-full bg-[#13193a] text-white text-xs font-bold flex items-center justify-center shrink-0">
            {iniciales(nombre) || "—"}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#13193a] truncate">
              {nombre || "Cliente sin nombre"}
            </p>
            <p className="text-xs text-gray-400 truncate">
              Serie{" "}
              <span className="font-medium text-gray-500 tracking-wide">{serie || "sin dato"}</span>
            </p>
          </div>
        </div>

        {/* Datos editables */}
        <div className="px-6 pt-5 pb-6 space-y-4">
          {/* CURP (18) a todo lo ancho; RFC y teléfono caben en media fila */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            {[CAMPOS[1], CAMPOS[0], CAMPOS[2]].map((c) => (
              <div key={c.k} className={c.k === "curp" ? "col-span-2" : ""}>
                <CampoDato
                  campo={c}
                  value={form[c.k]}
                  original={inicial[c.k]}
                  error={errores[c.k]}
                  onChange={(v) => setForm((f) => ({ ...f, [c.k]: v }))}
                />
              </div>
            ))}
          </div>
          {errorGuardar && (
            <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">
              {errorGuardar}
            </p>
          )}
        </div>

        {/* Acciones */}
        <div className="flex items-center justify-end gap-2 px-6 py-4 bg-gray-50 border-t border-gray-100">
          {hayCambios ? (
            <>
              <button
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold text-gray-500 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-40 transition-all"
              >
                Continuar sin guardar
              </button>
              <button
                onClick={guardar}
                disabled={hayErrores || saving}
                className="px-5 py-2.5 rounded-xl bg-[#13193a] hover:bg-[#1e2a50] text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {saving ? "Guardando…" : "Guardar y continuar"}
              </button>
            </>
          ) : (
            <button
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-[#13193a] hover:bg-[#1e2a50] text-white text-sm font-bold transition-all"
            >
              {faltantes > 0 ? "Continuar sin capturar" : "Los datos son correctos"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

import { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { actualizarDatosContactoCliente } from "../../../services/clientes";

// Aviso al iniciar una renovación (paso 1): pide revisar RFC, CURP y teléfono
// del cliente para ir actualizando la cartera. Nombre y número de serie son
// solo de referencia. No bloquea: se puede continuar sin cambios.

const RFC_RE = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
const CURP_RE = /^[A-Z][AEIOUX][A-Z]{2}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/;
const TEL_RE = /^\d{10}$/;

function validar(f) {
  const e = {};
  if (f.rfc && !RFC_RE.test(f.rfc))
    e.rfc = "RFC inválido (12 o 13 caracteres con homoclave)";
  if (f.curp && !CURP_RE.test(f.curp)) e.curp = "CURP inválida (18 caracteres)";
  if (f.telefono && !TEL_RE.test(f.telefono))
    e.telefono = "El teléfono debe tener 10 dígitos";
  return e;
}

function Referencia({ label, value }) {
  return (
    <div>
      <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1">
        {label}
      </p>
      <p className="text-sm font-semibold text-[#13193a] break-all">
        {value || <span className="text-gray-300 font-normal">Sin datos aún</span>}
      </p>
    </div>
  );
}

function Campo({ label, value, onChange, error, inputMode, maxLength }) {
  return (
    <div>
      <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1.5">
        {label}
      </label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Sin datos aún"
        inputMode={inputMode}
        maxLength={maxLength}
        className={
          "w-full px-3 py-2.5 rounded-xl border bg-white text-sm text-gray-700 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-[#13193a]/15 focus:border-[#13193a] transition-all " +
          (error ? "border-red-300" : "border-gray-200")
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

  const setF = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const cambios = Object.fromEntries(
    Object.keys(form)
      .filter((k) => form[k].trim() !== (inicial[k] ?? "").trim())
      .map((k) => [k, form[k]]),
  );
  // Solo se valida lo que se modificó: un dato viejo con formato raro no
  // debe impedir guardar, por ejemplo, un teléfono nuevo.
  const errores = validar(cambios);
  const hayCambios = Object.keys(cambios).length > 0;
  const nombre = `${cliente?.nombre ?? ""} ${cliente?.apellido ?? ""}`.trim();

  const guardar = async () => {
    if (!hayCambios || Object.keys(errores).length) return;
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
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
        <div className="flex items-start gap-3 px-6 py-4 border-b border-gray-100">
          <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#13193a]">
              Verifica los datos de tu cliente
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Antes de continuar con la renovación, confirma que el RFC, la CURP
              y el teléfono sean correctos. Si falta alguno, aprovecha para
              capturarlo.
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4 bg-gray-50 rounded-xl p-4">
            <Referencia label="Cliente" value={nombre} />
            <Referencia label="No. de serie" value={serie} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Campo
              label="RFC"
              value={form.rfc}
              onChange={(v) => setF("rfc", v.toUpperCase().replace(/\s/g, ""))}
              error={errores.rfc}
              maxLength={13}
            />
            <Campo
              label="CURP"
              value={form.curp}
              onChange={(v) => setF("curp", v.toUpperCase().replace(/\s/g, ""))}
              error={errores.curp}
              maxLength={18}
            />
          </div>
          <Campo
            label="Teléfono"
            value={form.telefono}
            onChange={(v) => setF("telefono", v.replace(/\D/g, ""))}
            error={errores.telefono}
            inputMode="numeric"
            maxLength={10}
          />
          {errorGuardar && (
            <p className="text-xs text-red-500">{errorGuardar}</p>
          )}
        </div>

        <div className="flex gap-3 px-6 pb-6">
          <button
            onClick={onClose}
            disabled={saving}
            className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-40"
          >
            {hayCambios ? "Continuar sin guardar" : "Los datos son correctos"}
          </button>
          <button
            onClick={guardar}
            disabled={!hayCambios || Object.keys(errores).length > 0 || saving}
            className="flex-1 py-2.5 rounded-xl bg-[#13193a] hover:bg-[#1e2a50] text-white text-sm font-bold disabled:opacity-40 transition-all flex items-center justify-center gap-2"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {saving ? "Guardando…" : "Guardar y continuar"}
          </button>
        </div>
      </div>
    </div>
  );
}

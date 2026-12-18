// Campos del conductor habitual para el endoso A (operador y admin).
// Helpers y forma del form en ../constants/conductor.js

const lblCls = "block text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1.5";

export default function CamposConductor({ form, set, inpCls, actual }) {
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wide">
          Conductor habitual
        </p>
        {actual && (
          <p className="text-[10px] text-gray-400 truncate">Actual: {actual}</p>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className={lblCls}>
            Nombre <span className="text-red-400">*</span>
          </label>
          <input value={form.condNombre} onChange={(e) => set("condNombre", e.target.value.toUpperCase())} className={inpCls} />
        </div>
        <div>
          <label className={lblCls}>
            Ap. Paterno <span className="text-red-400">*</span>
          </label>
          <input value={form.condApellido1} onChange={(e) => set("condApellido1", e.target.value.toUpperCase())} className={inpCls} />
        </div>
        <div>
          <label className={lblCls}>Ap. Materno</label>
          <input value={form.condApellido2} onChange={(e) => set("condApellido2", e.target.value.toUpperCase())} className={inpCls} />
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div>
          <label className={lblCls}>
            Sexo <span className="text-red-400">*</span>
          </label>
          <select value={form.condSexo} onChange={(e) => set("condSexo", e.target.value)} className={inpCls}>
            <option value="">Selecciona</option>
            <option value="M">MASCULINO</option>
            <option value="F">FEMENINO</option>
          </select>
        </div>
        <div>
          <label className={lblCls}>
            Edad <span className="text-red-400">*</span>
          </label>
          <input
            type="number"
            min={18}
            max={99}
            value={form.condEdad}
            onChange={(e) => set("condEdad", e.target.value.replace(/\D/g, "").slice(0, 2))}
            className={inpCls}
          />
        </div>
        <p className="col-span-2 sm:col-span-1 sm:self-end sm:pb-2.5 text-[10px] text-gray-400 leading-tight">
          Se registra en Clientes como conductor habitual.
        </p>
      </div>
    </div>
  );
}

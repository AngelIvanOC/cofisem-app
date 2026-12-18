// Conductor habitual para el endoso A (operador y admin): nombre completo,
// sexo y edad. Helpers en ../constants/conductor.js
const lblCls = "block text-[11px] font-bold text-gray-400 uppercase tracking-wide mb-1.5";

export default function CamposConductor({ form, set, inpCls, actual }) {
  return (
    <div className="space-y-1.5">
      {actual && <p className="text-[10px] text-gray-400 truncate">Actual: {actual}</p>}
      <div className="grid grid-cols-2 sm:grid-cols-[1fr_8rem_5rem] gap-3">
        <div className="col-span-2 sm:col-span-1">
          <label className={lblCls}>
            Conductor habitual <span className="text-red-400">*</span>
          </label>
          <input
            value={form.condNombre}
            onChange={(e) => set("condNombre", e.target.value.toUpperCase())}
            placeholder="Nombre completo"
            className={inpCls}
          />
        </div>
        <div>
          <label className={lblCls}>
            Sexo <span className="text-red-400">*</span>
          </label>
          <select value={form.condSexo} onChange={(e) => set("condSexo", e.target.value)} className={inpCls}>
            <option value="">—</option>
            <option value="M">M</option>
            <option value="F">F</option>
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
      </div>
    </div>
  );
}

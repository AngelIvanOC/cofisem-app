// Genera y descarga el informe PDF de una autoinspección.
import { ESTATUS, fmtFechaHora } from "./inspecciones";
import { ordenFotos, labelAngulo } from "../features/autoinspeccion/angulos";

async function aDataURL(url) {
  const r = await fetch(url);
  const b = await r.blob();
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = rej;
    fr.readAsDataURL(b);
  });
}

const TIPO = { auto: "Auto", camioneta: "Camioneta", moto: "Moto" };

export async function descargarInformePDF(i, fotos) {
  const [{ pdf }, { default: InspeccionPDF }, { createElement }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("../components/pdf/InspeccionPDF"),
    import("react"),
  ]);
  const porAngulo = Object.fromEntries(fotos.map((f) => [f.angulo, f]));
  const lista = await Promise.all(
    ordenFotos(i.tipo_vehiculo, fotos).map(async (a) => {
      const f = porAngulo[a];
      const src = f?.url ? await aDataURL(f.url).catch(() => null) : null;
      const geo = f?.latitud != null ? ` · ${f.latitud.toFixed(5)}, ${f.longitud.toFixed(5)}` : "";
      return { titulo: labelAngulo(a), src, sub: f ? `${fmtFechaHora(f.tomada_en)}${geo}` : "" };
    }),
  );
  const data = {
    inspeccion: i,
    estatus: ESTATUS[i.estatus]?.label ?? i.estatus,
    generado: fmtFechaHora(new Date().toISOString()),
    datos: [
      ["Aseguradora", i.aseguradoras?.nombre],
      ["Tipo de vehículo", TIPO[i.tipo_vehiculo]],
      ["Número de serie", i.serie],
      ["Póliza", i.poliza_numero],
      ["Vehículo", i.vehiculo_descripcion],
      ["Fotos", `${i.fotos_tomadas} de ${i.fotos_requeridas}`],
      ["Registro", fmtFechaHora(i.creado_en)],
      ["Completada", i.completado_en ? fmtFechaHora(i.completado_en) : ""],
      ["Vigencia del link", fmtFechaHora(i.expira_en)],
    ],
    asegurado: [
      ["Nombre", i.cliente_nombre],
      ["Correo", i.cliente_email],
      ["Teléfono", i.cliente_telefono],
    ],
    agente: [
      ["Nombre", [i.agente?.nombre, i.agente?.apellido].filter(Boolean).join(" ")],
      ["Correo", i.agente?.email],
      ["Oficina", i.oficinas?.nombre],
    ],
    fotos: lista,
  };
  const blob = await pdf(createElement(InspeccionPDF, { data })).toBlob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Inspeccion_${i.ticket}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

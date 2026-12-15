// Exportación de la vista de Pagos (admin) a Excel y PDF.
// Siempre exporta lo que el admin está viendo: respeta búsqueda y filtros.
import ExcelJS from "exceljs";
import { pdf } from "@react-pdf/renderer";
import { createElement } from "react";
import PagosPDF from "../../components/pdf/PagosPDF";

export const ESTATUS_BLOQUEADOS = ["CANCELADA", "VENCIDA", "ANULADA"];

const ETIQUETA_BLOQUEADA = {
  CANCELADA: "Cancelada",
  VENCIDA: "Vencida",
  ANULADA: "Anulada",
};

export function estatusFila(r) {
  if (ESTATUS_BLOQUEADOS.includes(r.estatusPoliza)) {
    return ETIQUETA_BLOQUEADA[r.estatusPoliza] ?? r.estatusPoliza;
  }
  if (r.cuotas === null) return "—";
  if (r.cuotas.some((c) => c.estatus === "ADEUDO")) return "Por aplicar";
  if (r.cuotas.some((c) => c.estatus === "PENDIENTE")) return "Por recibir";
  return "Al corriente";
}

const sumar = (cuotas, est) =>
  cuotas.filter((c) => c.estatus === est).reduce((s, c) => s + c.monto, 0);

export function filaExport(r) {
  const cuotas = r.cuotas ?? [];
  const totalCuotas = r.formaPago === "CONTADO" ? 1 : 4;
  const pagadas = cuotas.filter((c) => c.estatus === "PAGADO").length;
  return {
    poliza: r.id,
    asegurado: r.asegurado,
    oficina: r.oficina,
    formaPago: r.formaPago,
    cuotas: `${pagadas}/${totalCuotas}`,
    cobrado: sumar(cuotas, "PAGADO"),
    adeudo: sumar(cuotas, "ADEUDO"),
    porCobrar: sumar(cuotas, "PENDIENTE"),
    estatus: estatusFila(r),
  };
}

const ETIQUETA_CUOTA = {
  PAGADO: "Pagado",
  ADEUDO: "Adeudo",
  PENDIENTE: "Pendiente",
};

function nombreArchivo(ext) {
  const hoy = new Date();
  const f = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  return `pagos-${f}.${ext}`;
}

function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function estilizarEncabezado(ws) {
  const row = ws.getRow(1);
  row.height = 20;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF13193A" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };
}

const FMT_MONEDA = '"$"#,##0.00';

export async function exportarPagosExcel(rows, filtrosLabel) {
  const wb = new ExcelJS.Workbook();

  // Hoja 1: resumen por póliza
  const ws = wb.addWorksheet("Pagos");
  ws.columns = [
    { header: "Póliza", key: "poliza", width: 22 },
    { header: "Asegurado", key: "asegurado", width: 40 },
    { header: "Oficina", key: "oficina", width: 26 },
    { header: "Forma de pago", key: "formaPago", width: 16 },
    { header: "Cuotas pagadas", key: "cuotas", width: 15 },
    { header: "Cobrado", key: "cobrado", width: 14, style: { numFmt: FMT_MONEDA } },
    { header: "En adeudo", key: "adeudo", width: 14, style: { numFmt: FMT_MONEDA } },
    { header: "Por cobrar", key: "porCobrar", width: 14, style: { numFmt: FMT_MONEDA } },
    { header: "Estatus", key: "estatus", width: 15 },
  ];
  estilizarEncabezado(ws);
  const filas = rows.map(filaExport);
  filas.forEach((f) => ws.addRow(f));
  ws.getColumn("cuotas").alignment = { horizontal: "center" };

  const total = ws.addRow({
    poliza: "TOTAL",
    asegurado: `${filas.length} pólizas`,
    cobrado: filas.reduce((s, f) => s + f.cobrado, 0),
    adeudo: filas.reduce((s, f) => s + f.adeudo, 0),
    porCobrar: filas.reduce((s, f) => s + f.porCobrar, 0),
  });
  total.font = { bold: true };
  total.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E2E2" } };
  });

  // Hoja 2: detalle de cada cuota
  const wd = wb.addWorksheet("Detalle de cuotas");
  wd.columns = [
    { header: "Póliza", key: "poliza", width: 22 },
    { header: "Asegurado", key: "asegurado", width: 40 },
    { header: "Oficina", key: "oficina", width: 26 },
    { header: "Forma de pago", key: "formaPago", width: 16 },
    { header: "Cuota", key: "num", width: 8 },
    { header: "Vencimiento", key: "vto", width: 13 },
    { header: "Monto", key: "monto", width: 14, style: { numFmt: FMT_MONEDA } },
    { header: "Estatus cuota", key: "estatus", width: 14 },
    { header: "Fecha de pago", key: "fechaPago", width: 14 },
    { header: "Estatus póliza", key: "estatusPoliza", width: 14 },
  ];
  estilizarEncabezado(wd);
  rows.forEach((r) => {
    (r.cuotas ?? []).forEach((c) => {
      wd.addRow({
        poliza: r.id,
        asegurado: r.asegurado,
        oficina: r.oficina,
        formaPago: r.formaPago,
        num: c.num,
        vto: c.vto,
        monto: c.monto,
        estatus: ETIQUETA_CUOTA[c.estatus] ?? c.estatus,
        fechaPago: c.fechaPago ?? "",
        estatusPoliza: r.estatusPoliza,
      });
    });
  });
  wd.getColumn("num").alignment = { horizontal: "center" };

  if (filtrosLabel) {
    ws.headerFooter = { oddHeader: `&L${filtrosLabel}` };
  }

  const buf = await wb.xlsx.writeBuffer();
  descargar(
    new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    nombreArchivo("xlsx"),
  );
}

export async function exportarPagosPDF(rows, filtrosLabel) {
  const registros = rows.map(filaExport);
  const blob = await pdf(createElement(PagosPDF, { datos: { registros, filtrosLabel } })).toBlob();
  descargar(blob, nombreArchivo("pdf"));
}

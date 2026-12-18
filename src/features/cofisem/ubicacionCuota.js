// Dónde está cada cuota de una póliza COFISEM (pantalla "Buscar pólizas"
// de analista / administración): en qué corte entró, en cuál está
// programada, si sigue pendiente en Pagos o si ya no se cobrará.
//
// Sigue las MISMAS reglas con las que CorteOperador.cargarCuotasDia() mete
// una cuota al corte de un día (si cambian allá, cambiar aquí):
//  - Cobrada (RECIBIDO/APLICADO): corte de su fecha_recibido.
//  - Cobrada en GAMAN y falta completar: corte de pago_gaman.fecha_pago.
//  - Pendiente: corte de su fecha_vencimiento (o fecha_adelantado). Solo
//    mientras ese corte siga abierto; si ya cerró sin cobrarla, ya no sale
//    en él y solo queda pendiente en Pagos.
//  - La cuota del registro (cuota 1, o num_cuota_pago de un registro
//    parcial) entra en el corte de la póliza (fecha_corte).
import {
  polizaCancelada,
  recibidoEnGaman,
  cobradoEnGaman,
} from "../pagos/cuotasCofisem";

// lugar: CORTE (ya está en un corte), PROGRAMADA (corte futuro),
// PAGOS (pendiente sin corte), FUERA (no pasa por corte).
export function ubicacionCuota(c, p, hoy) {
  const info = c._info ?? {};
  const num = c.num_cuota ?? 1;
  const cuotaRegistro = p.registro_parcial ? (p.num_cuota_pago ?? 1) : 1;
  const baja = polizaCancelada(p) || !!p.perdida;
  const motivoBaja = p.perdida ? "póliza dada por perdida" : "póliza cancelada";

  // Cuota 1 que quedó "pól. pend. pago" al emitir y no se ha cobrado.
  if (info._saldoPendiente) {
    if (baja) return { lugar: "FUERA", texto: `No se cobrará (${motivoBaja})` };
    return {
      lugar: "PAGOS",
      texto: "Pendiente de pago en Pagos · entra al corte del día en que pague",
    };
  }
  if (info._porCompletarGaman) {
    return {
      lugar: "CORTE",
      fecha: info.fecha,
      texto: "Cobrada en GAMAN · falta completarla en este corte",
    };
  }
  const cobrada = c.estatus === "RECIBIDO" || c.estatus === "APLICADO";
  if (cobrada && c.fecha_recibido && !c._virtual) {
    return {
      lugar: "CORTE",
      fecha: c.fecha_recibido,
      texto:
        c.estatus === "RECIBIDO"
          ? "Cobrada · en Revisión de pagos, por aplicar"
          : "Cobrada y aplicada",
      nota: c.fecha_adelantado ? "Se adelantó" : null,
    };
  }
  if (num === cuotaRegistro) {
    return {
      lugar: "CORTE",
      fecha: p.fecha_corte,
      texto:
        info.bucket === "PENDIENTE" && c._virtual
          ? "Va con el registro de la póliza · falta capturar el cobro"
          : "Se cobró al registrar la póliza",
    };
  }
  if (c.estatus === "APLICADO" && !c.fecha_recibido) {
    return { lugar: "FUERA", texto: "Pagada antes de registrarse en COFISEM" };
  }
  if (recibidoEnGaman(c) && !cobradoEnGaman(c)) {
    return { lugar: "FUERA", texto: "Cobrada en GAMAN (antes de COFISEM)" };
  }
  if (baja) return { lugar: "FUERA", texto: `No se cobrará (${motivoBaja})` };

  // Pendiente de cobro.
  if (c.fecha_adelantado) {
    return {
      lugar: "CORTE",
      fecha: c.fecha_adelantado,
      texto: "Adelantada a este corte · por cobrar",
    };
  }
  const vence = c.fecha_vencimiento ?? info.vence;
  if (!vence) return { lugar: "PAGOS", texto: "Pendiente en Pagos · sin fecha" };
  if (vence > hoy) {
    return { lugar: "PROGRAMADA", fecha: vence, texto: null };
  }
  return {
    lugar: "CORTE",
    fecha: vence,
    texto: vence === hoy ? "En el corte de hoy · por cobrar" : "Por cobrar",
    // Si el corte de esa fecha ya cerró, la pantalla lo cambia a PAGOS
    // (ver ajustarPorCorteCerrado).
    pendiente: true,
  };
}

// Una cuota pendiente cuyo corte ya cerró sin cobrarla ya no sale en ese
// corte: queda solo en Pagos.
export function ajustarPorCorteCerrado(u, corte) {
  if (!u.pendiente || !corte?.cerrado) return u;
  return {
    lugar: "PAGOS",
    fecha: u.fecha,
    texto: "Su corte cerró sin cobrarla · sigue pendiente en Pagos",
  };
}

// Estado de un corte (fila de corte_efectivo_entrega o null).
export function estadoCorte(corte, fecha, hoy) {
  if (!corte) {
    return fecha > hoy
      ? { label: "Próximo", cls: "bg-gray-50 text-gray-500 border-gray-200" }
      : { label: "Abierto", cls: "bg-sky-50 text-sky-700 border-sky-200" };
  }
  if (!corte.cerrado) {
    return corte.estatus_revision === "REGRESADO"
      ? { label: "Regresado", cls: "bg-red-50 text-red-700 border-red-200" }
      : { label: "Abierto", cls: "bg-sky-50 text-sky-700 border-sky-200" };
  }
  const r = corte.estatus_revision;
  if (r === "APROBADO")
    return { label: "Aprobado", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  if (r === "RECIBIDO")
    return { label: "Recibido", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  return { label: "Cerrado · en revisión", cls: "bg-amber-50 text-amber-700 border-amber-200" };
}

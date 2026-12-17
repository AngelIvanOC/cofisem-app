// Redondeo a centavos para comparar montos sin errores de punto flotante.
export const centavos = (n) => Math.round(Number(n) * 100);

// El mes se considera pagado cuando lo abonado cubre el total (al centavo).
export function estaPagado(total, abonado) {
  return total > 0 && centavos(abonado) >= centavos(total);
}

-- ════════════════════════════════════════════════════════════
-- Abonos del Estado de Cuenta (Gaman · Administración)
-- Registra cada transferencia/depósito con que el cliente va pagando
-- la comisión mensual del sistema ($100 por póliza de carro, $50 por moto,
-- + IVA). Los abonos se ligan a un mes (anio, mes); NO tocan la tabla de
-- pólizas ni el cálculo del estado de cuenta, solo se restan del total.
-- Solo el rol ADMINISTRACION puede leer, registrar, editar o borrar abonos.
-- ════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.abonos_estado_cuenta (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  anio        integer       NOT NULL CHECK (anio BETWEEN 2000 AND 2100),
  mes         integer       NOT NULL CHECK (mes BETWEEN 1 AND 12),
  monto       numeric(12,2) NOT NULL CHECK (monto > 0),
  fecha_pago  date          NOT NULL,
  metodo      text          NOT NULL DEFAULT 'TRANSFERENCIA'
                            CHECK (metodo IN ('TRANSFERENCIA', 'DEPOSITO', 'EFECTIVO', 'OTRO')),
  referencia  text,
  creado_por  uuid          REFERENCES public.usuarios(id) DEFAULT auth.uid(),
  created_at  timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS abonos_estado_cuenta_periodo_idx
  ON public.abonos_estado_cuenta (anio, mes);

ALTER TABLE public.abonos_estado_cuenta ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS abonos_ec_select ON public.abonos_estado_cuenta;
DROP POLICY IF EXISTS abonos_ec_insert ON public.abonos_estado_cuenta;
DROP POLICY IF EXISTS abonos_ec_delete ON public.abonos_estado_cuenta;
DROP POLICY IF EXISTS abonos_ec_update ON public.abonos_estado_cuenta;

CREATE POLICY abonos_ec_select ON public.abonos_estado_cuenta
  FOR SELECT TO authenticated USING (public.es_admin());
CREATE POLICY abonos_ec_insert ON public.abonos_estado_cuenta
  FOR INSERT TO authenticated WITH CHECK (public.es_admin());
CREATE POLICY abonos_ec_delete ON public.abonos_estado_cuenta
  FOR DELETE TO authenticated USING (public.es_admin());
CREATE POLICY abonos_ec_update ON public.abonos_estado_cuenta
  FOR UPDATE TO authenticated USING (public.es_admin()) WITH CHECK (public.es_admin());

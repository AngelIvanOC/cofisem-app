-- Impide registrar dos vendedores con el mismo nombre completo
-- (mayúsculas, sin espacios dobles). Aplicado el 14 dic 2026, después de
-- unificar los duplicados existentes. La app también valida antes de guardar
-- (src/services/vendedores.js), ignorando acentos.
CREATE UNIQUE INDEX IF NOT EXISTS vendedores_nombre_completo_unico
  ON public.vendedores (
    upper(regexp_replace(btrim(nombre || ' ' || coalesce(apellido, '')), '\s+', ' ', 'g'))
  );

-- ============================================================
-- Contraseñas visibles solo para ADMINISTRACION — PARTE 2
-- Correr DESPUÉS de publicar AdminUsuarios.jsx: la versión anterior de esa
-- pantalla pide la columna directo y dejaría de mostrar la lista.
-- ============================================================
begin;

-- Se quita la lectura de la tabla completa y se devuelve columna por columna,
-- todas menos contrasena. Las filas las sigue limitando la RLS; anon conserva
-- el permiso porque la verificación pública de pólizas consulta usuarios.
--
-- OJO: una columna nueva en usuarios necesita su propio
--   grant select (columna) on public.usuarios to anon, authenticated;
-- y select("*") sobre usuarios ya no funciona desde la app.
revoke select on public.usuarios from anon, authenticated;
grant select (
  id, nombre, apellido, telefono, rol_id, activo, created_at,
  email, oficina_id, id_muestra, encargado_oficina
) on public.usuarios to anon, authenticated;

commit;

-- Para deshacer esta parte:
--   grant select on public.usuarios to anon, authenticated;

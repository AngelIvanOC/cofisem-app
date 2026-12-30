-- ============================================================
-- Contraseñas visibles solo para ADMINISTRACION — PARTE 1
-- Correr ANTES de publicar la versión de AdminUsuarios.jsx que usa
-- contrasenas_usuarios(). No afecta a la versión anterior de la app.
-- ============================================================
begin;

-- El botón del ojo en Usuarios lee las contraseñas por aquí.
-- A quien no es admin le regresa 0 filas.
create or replace function public.contrasenas_usuarios()
returns table (id uuid, contrasena text)
language sql
stable
security definer
set search_path to ''
as $$
  select u.id, u.contrasena
  from public.usuarios u
  where public.es_admin();
$$;

revoke execute on function public.contrasenas_usuarios() from public, anon;
grant execute on function public.contrasenas_usuarios() to authenticated;

-- Antes la política dejaba a cada quien escribir su propia fila, incluido
-- rol_id: un operador podía volverse ADMINISTRACION y leer todo. Ahora solo
-- el admin escribe. Leer el perfil propio y los nombres de los demás sigue
-- igual (usuario_lee_su_perfil, authenticated_read_usuarios_basico).
drop policy if exists usuarios_admin on public.usuarios;
create policy usuarios_admin on public.usuarios
  for all to authenticated
  using (public.es_admin())
  with check (public.es_admin());

commit;

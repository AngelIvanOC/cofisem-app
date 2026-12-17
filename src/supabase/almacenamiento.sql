-- ============================================================
-- Optimización de almacenamiento (17 dic 2026)
-- Herramienta en Gaman → Configuración → Almacenamiento (solo ADMINISTRACION).
-- Recomprime en el navegador del admin los archivos pesados que ya están
-- en Storage (audios → Opus 32 kbps, fotos HEIF/PNG → WebP) y los
-- reemplaza en el MISMO path, así ninguna referencia de la BD cambia.
-- Nada se borra: antes de reemplazar, la herramienta descarga un ZIP con
-- los originales, y cada reemplazo queda en storage_optimizaciones.
-- ============================================================

-- 1. Bitácora de cada archivo recomprimido
create table if not exists public.storage_optimizaciones (
  id              bigserial primary key,
  bucket          text        not null,
  path            text        not null,
  tipo_antes      text,
  tipo_despues    text,
  bytes_antes     bigint      not null,
  bytes_despues   bigint      not null,
  optimizado_por  uuid        default auth.uid(),
  optimizado_at   timestamptz not null default now()
);
create index if not exists storage_optimizaciones_path_idx
  on public.storage_optimizaciones (bucket, path);

alter table public.storage_optimizaciones enable row level security;
drop policy if exists storage_optimizaciones_admin on public.storage_optimizaciones;
create policy storage_optimizaciones_admin on public.storage_optimizaciones
  for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- 2. Uso por bucket (lo que muestra la tarjeta de la herramienta)
create or replace function public.storage_uso_buckets()
returns table (bucket text, archivos bigint, bytes bigint)
language plpgsql stable security definer
set search_path = public, storage
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo ADMINISTRACION';
  end if;
  return query
    select o.bucket_id::text, count(*)::bigint,
           coalesce(sum((o.metadata->>'size')::bigint), 0)::bigint
    from storage.objects o
    group by o.bucket_id
    order by 3 desc;
end $$;

-- 3. Archivos que conviene recomprimir.
--    Audios: todos los de más de 300 KB que no se hayan optimizado ya
--    (si se vuelve a subir un audio al mismo path, su tamaño cambia y
--    vuelve a aparecer). Fotos: las que no son WebP (HEIF de iPhone,
--    PNG) en los buckets de evidencias y documentación. Firmas y
--    croquis (siniestros-firmas) NO se tocan.
create or replace function public.storage_pendientes_optimizar()
returns table (bucket text, path text, tipo text, bytes bigint)
language plpgsql stable security definer
set search_path = public, storage
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo ADMINISTRACION';
  end if;
  return query
    select o.bucket_id::text, o.name::text, (o.metadata->>'mimetype')::text,
           (o.metadata->>'size')::bigint
    from storage.objects o
    where (
        (o.bucket_id = 'siniestros-audio'
          and (o.metadata->>'size')::bigint > 300 * 1024)
     or (o.bucket_id in ('siniestros-evidencia','corte-documentacion',
                         'corte-comprobantes','pagos-comprobantes')
          and (o.metadata->>'mimetype') in ('image/heif','image/heic','image/png','image/jpeg')
          and (o.metadata->>'size')::bigint > 100 * 1024)
      )
      and not exists (
        select 1 from public.storage_optimizaciones s
        where s.bucket = o.bucket_id and s.path = o.name
          and s.bytes_despues = (o.metadata->>'size')::bigint
      )
    order by (o.metadata->>'size')::bigint desc;
end $$;

revoke all on function public.storage_uso_buckets() from public, anon;
revoke all on function public.storage_pendientes_optimizar() from public, anon;
grant execute on function public.storage_uso_buckets() to authenticated;
grant execute on function public.storage_pendientes_optimizar() to authenticated;

-- 4. siniestros-evidencia solo tenía SELECT e INSERT: el reemplazo
--    (upsert) necesita UPDATE. Solo para ADMINISTRACION. No se agrega
--    DELETE: la herramienta nunca borra.
drop policy if exists "Admin puede reemplazar evidencias" on storage.objects;
create policy "Admin puede reemplazar evidencias" on storage.objects
  for update to authenticated
  using (bucket_id = 'siniestros-evidencia' and public.es_admin())
  with check (bucket_id = 'siniestros-evidencia' and public.es_admin());

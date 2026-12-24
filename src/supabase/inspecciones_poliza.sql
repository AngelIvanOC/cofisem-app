-- ============================================================
-- Enlace inspección ↔ póliza (24 dic 2026). Requiere inspecciones.sql.
--
-- La llave es aseguradora + número de póliza (sin importar guiones,
-- espacios, mayúsculas ni ceros a la izquierda). El enlace lo hace la BD,
-- sin importar qué se creó primero:
--   · Se crea la inspección y la póliza ya existe  -> se enlaza ahí mismo.
--   · Se registra la póliza y ya había inspección  -> se enlaza ahí mismo.
--   · Inspección sin número + póliza con la misma serie y aseguradora
--     -> toma el número de esa póliza.
--   · Se corrige el número de cualquiera de las dos -> se vuelve a enlazar.
-- El PDF del informe (bucket corte-documentacion, carpeta inspecciones/)
-- se agrega solo a polizas_cofisem.fotos_url = "Fotos del vehículo", aunque
-- el corte de esa póliza ya esté cerrado.
-- GAMAN y QUÁLITAS no usan esta autoinspección: nunca se enlazan.
-- ============================================================

alter table public.inspecciones
  add column if not exists poliza_cofisem_id bigint
    references public.polizas_cofisem(id) on delete set null,
  add column if not exists informe_path   text,  -- PDF en corte-documentacion
  add column if not exists informe_poliza text;  -- número impreso en ese PDF

create or replace function public.poliza_norm(p text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select nullif(ltrim(upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')), '0'), '');
$$;

create index if not exists polizas_cofisem_numero_norm_idx
  on public.polizas_cofisem (public.poliza_norm(numero_poliza));
create index if not exists inspecciones_poliza_norm_idx
  on public.inspecciones (public.poliza_norm(poliza_numero));
create index if not exists inspecciones_serie_norm_idx
  on public.inspecciones (public.poliza_norm(serie));
create index if not exists inspecciones_poliza_cofisem_idx
  on public.inspecciones (poliza_cofisem_id);

create or replace function public.inspeccion_aseguradora_permitida(p_nombre text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select upper(trim(coalesce(p_nombre, ''))) not in ('', 'GAMAN', 'QUALITAS', 'QUÁLITAS');
$$;

-- Póliza que le toca a una inspección. Si hubiera dos con el mismo número
-- gana la que no está cancelada y, de esas, la más reciente.
create or replace function public.inspeccion_buscar_poliza_id(p_aseguradora_id bigint, p_numero text)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select p.id
    from polizas_cofisem p
    join aseguradoras a on upper(trim(a.nombre)) = upper(trim(p.aseguradora))
   where a.id = p_aseguradora_id
     and p.ramo = 'AUTOS'
     and poliza_norm(p.numero_poliza) = poliza_norm(p_numero)
   order by p.cancelada, p.id desc
   limit 1;
$$;
revoke all on function public.inspeccion_buscar_poliza_id(bigint, text) from public, anon, authenticated;

-- ── Lado inspección ──────────────────────────────────────────
create or replace function public.inspecciones_enlazar_poliza()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.poliza_numero := nullif(upper(trim(coalesce(new.poliza_numero, ''))), '');
  new.poliza_cofisem_id := inspeccion_buscar_poliza_id(new.aseguradora_id, new.poliza_numero);
  return new;
end;
$$;

drop trigger if exists trg_inspecciones_enlazar_poliza on public.inspecciones;
create trigger trg_inspecciones_enlazar_poliza
  before insert or update of poliza_numero, aseguradora_id on public.inspecciones
  for each row execute function public.inspecciones_enlazar_poliza();

-- Pone (o quita, si cambió de póliza) el PDF en "Fotos del vehículo".
create or replace function public.inspecciones_respaldo_poliza()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and old.poliza_cofisem_id is not null and old.informe_path is not null
     and (old.poliza_cofisem_id is distinct from new.poliza_cofisem_id
          or old.informe_path is distinct from new.informe_path) then
    update polizas_cofisem
       set fotos_url = array_remove(fotos_url, old.informe_path)
     where id = old.poliza_cofisem_id and old.informe_path = any (fotos_url);
  end if;
  if new.poliza_cofisem_id is not null and new.informe_path is not null then
    update polizas_cofisem
       set fotos_url = array_append(fotos_url, new.informe_path)
     where id = new.poliza_cofisem_id and not (new.informe_path = any (fotos_url));
  end if;
  return null;
end;
$$;

drop trigger if exists trg_inspecciones_respaldo_poliza on public.inspecciones;
create trigger trg_inspecciones_respaldo_poliza
  after insert or update of poliza_cofisem_id, informe_path, poliza_numero, aseguradora_id
  on public.inspecciones
  for each row execute function public.inspecciones_respaldo_poliza();

-- ── Lado póliza ──────────────────────────────────────────────
-- Antes de guardar: el PDF de sus inspecciones siempre queda en fotos_url
-- (la app guarda el arreglo completo y podría traer uno viejo sin el PDF).
create or replace function public.polizas_cofisem_fotos_inspeccion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_path text;
begin
  if new.ramo <> 'AUTOS' or not inspeccion_aseguradora_permitida(new.aseguradora) then
    return new;
  end if;
  for v_path in
    select i.informe_path
      from inspecciones i
      join aseguradoras a on a.id = i.aseguradora_id
     where i.informe_path is not null
       and upper(trim(a.nombre)) = upper(trim(new.aseguradora))
       and (i.poliza_cofisem_id = new.id
            or (i.poliza_cofisem_id is null
                and poliza_norm(i.poliza_numero) = poliza_norm(new.numero_poliza))
            or (i.poliza_numero is null
                and length(poliza_norm(new.num_serie)) >= 8
                and poliza_norm(i.serie) = poliza_norm(new.num_serie)))
     order by i.creado_en
  loop
    if not (v_path = any (coalesce(new.fotos_url, '{}'))) then
      new.fotos_url := array_append(coalesce(new.fotos_url, '{}'), v_path);
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists trg_polizas_cofisem_fotos_inspeccion on public.polizas_cofisem;
create trigger trg_polizas_cofisem_fotos_inspeccion
  before insert or update of fotos_url, numero_poliza, aseguradora, num_serie, ramo
  on public.polizas_cofisem
  for each row execute function public.polizas_cofisem_fotos_inspeccion();

-- Después de guardar: enlaza las inspecciones que esperaban esta póliza.
create or replace function public.polizas_cofisem_enlazar_inspecciones()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_aseg_id bigint;
begin
  if tg_op = 'UPDATE'
     and new.numero_poliza is not distinct from old.numero_poliza
     and new.aseguradora   is not distinct from old.aseguradora
     and new.num_serie     is not distinct from old.num_serie
     and new.ramo          is not distinct from old.ramo then
    return null;
  end if;

  select id into v_aseg_id from aseguradoras
   where upper(trim(nombre)) = upper(trim(new.aseguradora))
     and inspeccion_aseguradora_permitida(nombre)
   limit 1;

  -- Se corrigió el número o la aseguradora: lo ya enlazado sigue a la póliza.
  -- Si pasó a una aseguradora/ramo sin autoinspección, el trigger de
  -- inspecciones no la encuentra y la desenlaza.
  if tg_op = 'UPDATE' then
    update inspecciones
       set poliza_numero  = new.numero_poliza,
           aseguradora_id = coalesce(v_aseg_id, aseguradora_id)
     where poliza_cofisem_id = new.id;
  end if;

  if v_aseg_id is null or new.ramo <> 'AUTOS' then
    return null;
  end if;

  -- Ya traían este número (se creó primero la inspección).
  update inspecciones
     set poliza_numero = new.numero_poliza
   where poliza_cofisem_id is null
     and aseguradora_id = v_aseg_id
     and poliza_norm(poliza_numero) = poliza_norm(new.numero_poliza);

  -- Se generaron sin número: se reconocen por la serie del vehículo.
  if length(poliza_norm(new.num_serie)) >= 8 then
    update inspecciones
       set poliza_numero = new.numero_poliza
     where poliza_numero is null
       and estatus <> 'cancelado'
       and aseguradora_id = v_aseg_id
       and poliza_norm(serie) = poliza_norm(new.num_serie);
  end if;
  return null;
end;
$$;

drop trigger if exists trg_polizas_cofisem_enlazar_inspecciones on public.polizas_cofisem;
create trigger trg_polizas_cofisem_enlazar_inspecciones
  after insert or update of numero_poliza, aseguradora, num_serie, ramo
  on public.polizas_cofisem
  for each row execute function public.polizas_cofisem_enlazar_inspecciones();

-- ── Búsquedas de la app ──────────────────────────────────────
-- Pólizas con ese número, de cualquier oficina (polizas_cofisem ya es
-- legible para todo usuario con sesión: security invoker).
create or replace function public.inspeccion_buscar_poliza(p_numero text)
returns table (
  id bigint, numero_poliza text, aseguradora text, aseguradora_id bigint,
  ramo text, cancelada boolean, permitida boolean, asegurado_nombre text,
  telefono text, num_serie text, placas text, tipo text, oficina text
)
language sql
stable
set search_path = public
as $$
  select p.id, p.numero_poliza, p.aseguradora, a.id, p.ramo, p.cancelada,
         a.id is not null and p.ramo = 'AUTOS' and inspeccion_aseguradora_permitida(p.aseguradora),
         p.asegurado_nombre, p.telefono, p.num_serie, p.placas, p.tipo, o.nombre
    from polizas_cofisem p
    left join aseguradoras a on upper(trim(a.nombre)) = upper(trim(p.aseguradora))
    left join oficinas o on o.id = p.oficina_id
   where poliza_norm(p.numero_poliza) = poliza_norm(p_numero)
   order by p.cancelada, p.id desc
   limit 10;
$$;
revoke all on function public.inspeccion_buscar_poliza(text) from public, anon;
grant execute on function public.inspeccion_buscar_poliza(text) to authenticated;

-- Inspecciones que corresponden a una póliza, aunque sean de otra oficina
-- (la póliza puede registrarse en una distinta). coincide:
--   numero       mismo número                       -> se enlaza
--   serie        misma serie y la inspección no tiene número -> se enlaza
--   otro_numero  misma serie pero con otro número   -> solo se avisa
create or replace function public.inspecciones_de_poliza(
  p_numero text, p_aseguradora text default null, p_serie text default null
)
returns table (
  id uuid, ticket text, estatus text, coincide text, poliza_numero text,
  aseguradora text, serie text, tipo_vehiculo text, cliente_nombre text,
  cliente_telefono text, informe_path text, fotos_tomadas int,
  fotos_requeridas int, creado_en timestamptz, oficina text
)
language sql
stable
security definer
set search_path = public
as $$
  select * from (
    select i.id, i.ticket, i.estatus,
           case
             when poliza_norm(i.poliza_numero) = poliza_norm(p_numero) then 'numero'
             when i.poliza_numero is null then 'serie'
             else 'otro_numero'
           end as coincide,
           i.poliza_numero, a.nombre, i.serie, i.tipo_vehiculo, i.cliente_nombre,
           i.cliente_telefono, i.informe_path, i.fotos_tomadas, i.fotos_requeridas,
           i.creado_en, o.nombre
      from inspecciones i
      join aseguradoras a on a.id = i.aseguradora_id
      left join oficinas o on o.id = i.oficina_id
     where i.estatus <> 'cancelado'
       and coalesce(get_rol_usuario() in ('OPERADOR', 'VENTAS', 'ANALISTA', 'ADMINISTRACION'), false)
       and (nullif(trim(p_aseguradora), '') is null
            or upper(trim(a.nombre)) = upper(trim(p_aseguradora)))
       and (poliza_norm(i.poliza_numero) = poliza_norm(p_numero)
            or (length(poliza_norm(p_serie)) >= 8
                and poliza_norm(i.serie) = poliza_norm(p_serie)))
  ) x
  order by (x.coincide = 'otro_numero'), x.creado_en desc
  limit 10;
$$;
revoke all on function public.inspecciones_de_poliza(text, text, text) from public, anon;
grant execute on function public.inspecciones_de_poliza(text, text, text) to authenticated;

-- ── Acciones de la app ───────────────────────────────────────
-- Asignar o corregir el número: el agente, los operadores de su oficina
-- (pueden ser quienes registran la póliza) o ADMINISTRACION.
create or replace function public.inspeccion_asignar_poliza(p_id uuid, p_numero text)
returns public.inspecciones
language plpgsql
security definer
set search_path = public
as $$
declare
  r inspecciones;
begin
  select * into r from inspecciones where id = p_id for update;
  if r.id is null or not coalesce(
       inspeccion_puede_gestionar(p_id) or inspecciones_ve_oficina(r.oficina_id), false) then
    raise exception 'No tienes permiso sobre esta inspección';
  end if;
  if r.estatus = 'cancelado' then
    raise exception 'La inspección está cancelada';
  end if;
  if poliza_norm(p_numero) is null then
    raise exception 'Escribe el número de póliza';
  end if;
  update inspecciones set poliza_numero = p_numero where id = p_id returning * into r;
  return r;
end;
$$;
revoke all on function public.inspeccion_asignar_poliza(uuid, text) from public, anon;
grant execute on function public.inspeccion_asignar_poliza(uuid, text) to authenticated;

-- Registra el PDF que la app acaba de subir (cuando el celular del cliente
-- no lo generó, o cambió el número de póliza). La ruta es fija.
create or replace function public.inspeccion_guardar_informe(p_id uuid)
returns public.inspecciones
language plpgsql
security definer
set search_path = public
as $$
declare
  r inspecciones;
  v_path text;
begin
  select * into r from inspecciones where id = p_id for update;
  if r.id is null or not coalesce(
       r.agente_id = auth.uid() or inspecciones_ve_todas()
       or inspecciones_ve_oficina(r.oficina_id), false) then
    raise exception 'No tienes permiso sobre esta inspección';
  end if;
  if r.estatus <> 'inspeccionado' then
    raise exception 'La inspección aún no está completa';
  end if;
  v_path := 'inspecciones/' || r.id || '/Inspeccion_' || r.ticket || '.pdf';
  if not exists (select 1 from storage.objects
                  where bucket_id = 'corte-documentacion' and name = v_path) then
    raise exception 'El informe no se subió';
  end if;
  update inspecciones set informe_path = v_path, informe_poliza = poliza_numero
   where id = p_id returning * into r;
  return r;
end;
$$;
revoke all on function public.inspeccion_guardar_informe(uuid) from public, anon;
grant execute on function public.inspeccion_guardar_informe(uuid) to authenticated;

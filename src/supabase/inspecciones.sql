-- ============================================================
-- Autoinspección vehicular remota (Fase 1)
-- Tablas inspecciones / inspeccion_fotos, bucket privado,
-- RLS, RPCs del agente, expiración con pg_cron y Realtime.
--
-- Acceso del cliente (sin login): SOLO por la Edge Function
-- "autoinspeccion", que valida token, vigencia y estatus con
-- service role. El público no ve nada directo.
-- Aplicada en Supabase el 15 dic 2026. Permisos por oficina: 23 dic 2026.
-- ============================================================

create sequence if not exists public.inspecciones_ticket_seq;

create table if not exists public.inspecciones (
  id                     uuid primary key default gen_random_uuid(),
  ticket                 text not null unique
                         default ('INS-' || lpad(nextval('public.inspecciones_ticket_seq')::text, 6, '0')),
  token                  text not null unique
                         default encode(extensions.gen_random_bytes(32), 'hex'),
  aseguradora_id         bigint not null references public.aseguradoras(id),
  poliza_numero          text,
  agente_id              uuid not null default auth.uid() references public.usuarios(id),
  oficina_id             bigint references public.oficinas(id),
  tipo_vehiculo          text not null check (tipo_vehiculo in ('auto', 'camioneta', 'moto')),
  serie                  text not null,
  vehiculo_descripcion   text,
  cliente_nombre         text not null,
  cliente_email          text,
  cliente_telefono       text,
  estatus                text not null default 'pendiente'
                         check (estatus in ('pendiente', 'en_proceso', 'inspeccionado', 'expirado', 'cancelado')),
  fotos_requeridas       int not null default 0,
  fotos_tomadas          int not null default 0,
  expira_en              timestamptz not null,
  creado_en              timestamptz not null default now(),
  terminos_aceptados_en  timestamptz,
  iniciado_en            timestamptz,
  completado_en          timestamptz,
  cancelado_en           timestamptz,
  cancelado_por          uuid references public.usuarios(id),
  correo_enviado_en      timestamptz,
  ultimo_acceso_en       timestamptz,
  notas                  text
);

create index if not exists inspecciones_agente_idx  on public.inspecciones (agente_id, creado_en desc);
create index if not exists inspecciones_creado_idx  on public.inspecciones (creado_en desc);
create index if not exists inspecciones_estatus_idx on public.inspecciones (estatus, expira_en);

create table if not exists public.inspeccion_fotos (
  id                   uuid primary key default gen_random_uuid(),
  inspeccion_id        uuid not null references public.inspecciones(id) on delete cascade,
  angulo               text not null,
  storage_path         text not null,
  tomada_en            timestamptz not null default now(),
  latitud              double precision,
  longitud             double precision,
  validacion_cliente   jsonb,
  validacion_servidor  jsonb,
  aprobada             boolean,
  intentos             int not null default 1,
  unique (inspeccion_id, angulo)
);

-- ── Reglas de negocio ────────────────────────────────────────
-- Gaman y Quálitas no entran (Quálitas tiene su propia autoinspección;
-- Gaman queda fuera de esta sección). Se rechazan aunque lleguen por
-- otra vía. También fija las fotos requeridas según el tipo.
create or replace function public.inspecciones_validar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_aseg text;
begin
  select upper(trim(nombre)) into v_aseg from aseguradoras where id = new.aseguradora_id;
  if v_aseg is null then
    raise exception 'Aseguradora no válida';
  end if;
  if v_aseg in ('GAMAN', 'QUALITAS', 'QUÁLITAS') then
    raise exception 'La autoinspección no aplica para %', v_aseg;
  end if;

  new.serie := upper(regexp_replace(coalesce(new.serie, ''), '\s', '', 'g'));
  if length(new.serie) < 5 then
    raise exception 'Número de serie inválido';
  end if;

  if tg_op = 'INSERT' then
    -- En sync con ANGULOS de la edge function autoinspeccion y angulos.js.
    new.fotos_requeridas := case when new.tipo_vehiculo = 'moto' then 6 else 8 end;
    if new.expira_en is null or new.expira_en <= now() then
      raise exception 'La vigencia debe ser futura';
    end if;
    if new.oficina_id is null then
      select oficina_id into new.oficina_id from usuarios where id = new.agente_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_inspecciones_validar on public.inspecciones;
create trigger trg_inspecciones_validar
  before insert or update of aseguradora_id, serie, tipo_vehiculo on public.inspecciones
  for each row execute function public.inspecciones_validar();

-- ── Permisos ─────────────────────────────────────────────────
create or replace function public.inspecciones_ve_todas()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(get_rol_usuario() in ('ADMINISTRACION', 'ANALISTA', 'SUPERVISOR_SINIESTROS'), false);
$$;

-- El operador ve las inspecciones de su oficina (las suyas y las de sus
-- compañeros). Las que no tienen oficina no le salen a ningún operador.
create or replace function public.inspecciones_ve_oficina(p_oficina_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_oficina_id is not null
     and coalesce(get_rol_usuario() = 'OPERADOR', false)
     and es_misma_oficina(p_oficina_id);
$$;

create or replace function public.inspecciones_puede_crear()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(get_rol_usuario() in ('OPERADOR', 'VENTAS', 'ADMINISTRACION'), false);
$$;

alter table public.inspecciones     enable row level security;
alter table public.inspeccion_fotos enable row level security;

revoke all on public.inspecciones     from anon, authenticated;
revoke all on public.inspeccion_fotos from anon, authenticated;
grant select on public.inspecciones     to authenticated;
grant select on public.inspeccion_fotos to authenticated;
grant insert (aseguradora_id, poliza_numero, tipo_vehiculo, serie, vehiculo_descripcion,
              cliente_nombre, cliente_email, cliente_telefono, expira_en, notas)
  on public.inspecciones to authenticated;
grant usage on sequence public.inspecciones_ticket_seq to authenticated;

drop policy if exists inspecciones_select on public.inspecciones;
create policy inspecciones_select on public.inspecciones
  for select to authenticated
  using (
    agente_id = auth.uid()
    or public.inspecciones_ve_todas()
    or public.inspecciones_ve_oficina(oficina_id)
  );

drop policy if exists inspecciones_insert on public.inspecciones;
create policy inspecciones_insert on public.inspecciones
  for insert to authenticated
  with check (agente_id = auth.uid() and public.inspecciones_puede_crear());

drop policy if exists inspeccion_fotos_select on public.inspeccion_fotos;
create policy inspeccion_fotos_select on public.inspeccion_fotos
  for select to authenticated
  using (exists (select 1 from public.inspecciones i where i.id = inspeccion_id));

-- ── Acciones del agente (RPC) ────────────────────────────────
create or replace function public.inspeccion_puede_gestionar(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from inspecciones i
    where i.id = p_id
      and (i.agente_id = auth.uid() or get_rol_usuario() = 'ADMINISTRACION')
  );
$$;

-- Extiende la vigencia N horas desde ahora (o desde la vigencia actual
-- si todavía no vence). Reactiva una inspección expirada.
create or replace function public.inspeccion_extender(p_id uuid, p_horas int)
returns public.inspecciones
language plpgsql
security definer
set search_path = public
as $$
declare
  r inspecciones;
begin
  if not inspeccion_puede_gestionar(p_id) then
    raise exception 'No tienes permiso sobre esta inspección';
  end if;
  if p_horas is null or p_horas < 1 or p_horas > 24 * 30 then
    raise exception 'Horas inválidas';
  end if;
  select * into r from inspecciones where id = p_id for update;
  if r.estatus in ('inspeccionado', 'cancelado') then
    raise exception 'No se puede extender una inspección %', r.estatus;
  end if;
  update inspecciones
     set expira_en = greatest(expira_en, now()) + make_interval(hours => p_horas),
         estatus   = case when estatus = 'expirado'
                          then (case when iniciado_en is null then 'pendiente' else 'en_proceso' end)
                          else estatus end
   where id = p_id
   returning * into r;
  return r;
end;
$$;

-- Cancela e invalida el token de inmediato (se reemplaza por otro).
create or replace function public.inspeccion_cancelar(p_id uuid)
returns public.inspecciones
language plpgsql
security definer
set search_path = public
as $$
declare
  r inspecciones;
begin
  if not inspeccion_puede_gestionar(p_id) then
    raise exception 'No tienes permiso sobre esta inspección';
  end if;
  update inspecciones
     set estatus = 'cancelado',
         cancelado_en = now(),
         cancelado_por = auth.uid(),
         token = encode(extensions.gen_random_bytes(32), 'hex')
   where id = p_id and estatus <> 'inspeccionado'
   returning * into r;
  if r.id is null then
    raise exception 'No se puede cancelar una inspección ya inspeccionada';
  end if;
  return r;
end;
$$;

revoke all on function public.inspeccion_extender(uuid, int) from public, anon;
revoke all on function public.inspeccion_cancelar(uuid)       from public, anon;
grant execute on function public.inspeccion_extender(uuid, int) to authenticated;
grant execute on function public.inspeccion_cancelar(uuid)       to authenticated;

-- ── Expiración automática ───────────────────────────────────
create or replace function public.inspecciones_marcar_expiradas()
returns int
language sql
security definer
set search_path = public
as $$
  with u as (
    update inspecciones set estatus = 'expirado'
     where estatus in ('pendiente', 'en_proceso') and expira_en < now()
    returning 1
  )
  select count(*)::int from u;
$$;
revoke all on function public.inspecciones_marcar_expiradas() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'inspecciones_expirar';
select cron.schedule('inspecciones_expirar', '*/10 * * * *', $$select public.inspecciones_marcar_expiradas()$$);

-- ── Storage: bucket privado ─────────────────────────────────
-- Ruta: <inspeccion_id>/<angulo>.jpg. Subida solo con signed upload URL
-- generada por la Edge Function; lectura del panel con signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inspecciones', 'inspecciones', false, 8 * 1024 * 1024, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update set public = false;

drop policy if exists inspecciones_fotos_lectura on storage.objects;
create policy inspecciones_fotos_lectura on storage.objects
  for select to authenticated
  using (
    bucket_id = 'inspecciones'
    and exists (
      select 1 from public.inspecciones i
      where i.id::text = (storage.foldername(name))[1]
    )
  );

-- ── Realtime (avance en vivo en el panel) ───────────────────
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'inspecciones'
  ) then
    alter publication supabase_realtime add table public.inspecciones;
  end if;
end $$;

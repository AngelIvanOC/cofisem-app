-- ============================================================
-- App Android de ajustadores (28 dic 2026)
--   ajustador_dispositivos : celulares vinculados (uno por instalación)
--   siniestros_alertas     : una alerta por cada asignación; suena en el
--                            celular hasta que el ajustador marca Enterado
-- El celular se identifica con un token propio (aquí solo se guarda su
-- hash), así la alarma sigue funcionando aunque la sesión de la app expire.
-- ============================================================

create table if not exists public.ajustador_dispositivos (
  id          uuid primary key default gen_random_uuid(),
  usuario_id  uuid not null references public.usuarios(id) on delete cascade,
  token_hash  text not null unique,
  canal       text not null unique,          -- canal de Realtime, no adivinable
  modelo      text,
  version_app text,
  creado_at   timestamptz not null default now(),
  visto_at    timestamptz not null default now()
);
create index if not exists ajustador_dispositivos_usuario_idx on public.ajustador_dispositivos (usuario_id);

create table if not exists public.siniestros_alertas (
  id             bigint generated always as identity primary key,
  siniestro_id   integer not null references public.siniestros(id) on delete cascade,
  ajustador_id   uuid not null references public.usuarios(id) on delete cascade,
  creada_at      timestamptz not null default now(),
  enterado_at    timestamptz,
  dispositivo_id uuid references public.ajustador_dispositivos(id) on delete set null,
  cancelada_at   timestamptz                 -- se reasignó a otro ajustador
);
create index if not exists siniestros_alertas_pendientes_idx
  on public.siniestros_alertas (ajustador_id) where enterado_at is null and cancelada_at is null;
create index if not exists siniestros_alertas_siniestro_idx on public.siniestros_alertas (siniestro_id);

alter table public.ajustador_dispositivos enable row level security;  -- sin políticas: solo por las funciones
alter table public.siniestros_alertas     enable row level security;

drop policy if exists siniestros_alertas_lectura on public.siniestros_alertas;
create policy siniestros_alertas_lectura on public.siniestros_alertas for select to authenticated
  using (ajustador_id = (select auth.uid())
         or (select public.get_rol_usuario()) in ('CABINERO_SINIESTROS','SUPERVISOR_SINIESTROS','ADMINISTRACION'));

-- ── Vincular este celular con el ajustador que inició sesión ──
create or replace function public.ajustador_vincular_dispositivo(p_modelo text, p_version text)
returns json language plpgsql security definer set search_path to '' as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_canal text := 'ajustador-' || encode(extensions.gen_random_bytes(16), 'hex');
begin
  if not exists (
    select 1 from public.usuarios u join public.roles r on r.id = u.rol_id
    where u.id = auth.uid() and u.activo and r.nombre = 'AJUSTADOR'
  ) then
    raise exception 'Solo un ajustador activo puede vincular su celular';
  end if;
  insert into public.ajustador_dispositivos (usuario_id, token_hash, canal, modelo, version_app)
  values (auth.uid(), encode(extensions.digest(v_token, 'sha256'), 'hex'), v_canal, left(p_modelo, 80), left(p_version, 20));
  return json_build_object('token', v_token, 'canal', v_canal);
end $$;

-- ── Lo que debe estar sonando en este celular ─────────────────
-- vinculado=false: el celular se desvinculó o el usuario se dio de baja.
create or replace function public.ajustador_alertas_pendientes(p_token text)
returns json language plpgsql security definer set search_path to '' as $$
declare
  v_uid uuid;
begin
  update public.ajustador_dispositivos d set visto_at = now()
    from public.usuarios u join public.roles r on r.id = u.rol_id
   where d.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and u.id = d.usuario_id and u.activo and r.nombre = 'AJUSTADOR'
  returning d.usuario_id into v_uid;
  if v_uid is null then
    return json_build_object('vinculado', false, 'alertas', '[]'::json);
  end if;
  return json_build_object('vinculado', true, 'alertas', coalesce((
    select json_agg(json_build_object(
             'id', a.id, 'siniestro_id', s.id, 'folio', s.numero_siniestro,
             'tipo', s.tipo_siniestro, 'ubicacion', s.ubicacion, 'creada_at', a.creada_at) order by a.id)
      from public.siniestros_alertas a join public.siniestros s on s.id = a.siniestro_id
     where a.ajustador_id = v_uid and a.enterado_at is null and a.cancelada_at is null
       and s.ajustador_id = v_uid and s.estatus = 'Asignado'
       and a.creada_at > now() - interval '24 hours'), '[]'::json));
end $$;

-- ── Botón "Enterado" ──────────────────────────────────────────
create or replace function public.ajustador_alerta_enterado(p_token text, p_alerta_id bigint)
returns boolean language plpgsql security definer set search_path to '' as $$
begin
  update public.siniestros_alertas a
     set enterado_at = coalesce(a.enterado_at, now()), dispositivo_id = coalesce(a.dispositivo_id, d.id)
    from public.ajustador_dispositivos d
   where d.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and a.id = p_alerta_id and a.ajustador_id = d.usuario_id;
  return found;
end $$;

-- ── Al salir de la app, el celular deja de recibir alertas ────
create or replace function public.ajustador_desvincular_dispositivo(p_token text)
returns void language sql security definer set search_path to '' as $$
  delete from public.ajustador_dispositivos
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;

revoke all on function public.ajustador_vincular_dispositivo(text, text)     from public, anon;
revoke all on function public.ajustador_alertas_pendientes(text)             from public;
revoke all on function public.ajustador_alerta_enterado(text, bigint)        from public;
revoke all on function public.ajustador_desvincular_dispositivo(text)        from public;
grant execute on function public.ajustador_vincular_dispositivo(text, text)  to authenticated;
grant execute on function public.ajustador_alertas_pendientes(text)          to anon, authenticated;
grant execute on function public.ajustador_alerta_enterado(text, bigint)     to anon, authenticated;
grant execute on function public.ajustador_desvincular_dispositivo(text)     to anon, authenticated;

-- ── Al asignar (o reasignar) un siniestro se crea la alerta ───
-- Nunca debe tumbar el guardado del siniestro: cualquier error se avisa y sigue.
create or replace function public.siniestros_crear_alerta()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  v_canal text;
begin
  if tg_op = 'UPDATE' and new.ajustador_id is not distinct from old.ajustador_id then
    return null;
  end if;
  begin
    if tg_op = 'UPDATE' then
      update public.siniestros_alertas set cancelada_at = now()
       where siniestro_id = new.id and enterado_at is null and cancelada_at is null;
      -- Aviso al ajustador anterior para que deje de sonar.
      for v_canal in select canal from public.ajustador_dispositivos where usuario_id = old.ajustador_id loop
        perform realtime.send('{}'::jsonb, 'alerta', v_canal, false);
      end loop;
    end if;
    if new.ajustador_id is not null then
      insert into public.siniestros_alertas (siniestro_id, ajustador_id) values (new.id, new.ajustador_id);
      -- El mensaje va vacío: solo despierta al celular, que pide el detalle con su token.
      for v_canal in select canal from public.ajustador_dispositivos where usuario_id = new.ajustador_id loop
        perform realtime.send('{}'::jsonb, 'alerta', v_canal, false);
      end loop;
    end if;
  exception when others then
    raise warning 'siniestros_crear_alerta: %', sqlerrm;
  end;
  return null;
end $$;
revoke all on function public.siniestros_crear_alerta() from public, anon, authenticated;

drop trigger if exists trg_siniestros_crear_alerta on public.siniestros;
create trigger trg_siniestros_crear_alerta
  after insert or update of ajustador_id on public.siniestros
  for each row execute function public.siniestros_crear_alerta();

-- ── Llamada telefónica: solo si la app NO está conectada ──────
-- La app se reporta cada minuto. Si el ajustador no tiene la app, o su
-- celular lleva más de 3 minutos sin reportarse, se le llama como antes.
create or replace function public.notificar_ajustador_nuevo_siniestro()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  ajustador_record record;
begin
  if new.ajustador_id is not null
     and not exists (select 1 from public.ajustador_dispositivos
                      where usuario_id = new.ajustador_id and visto_at > now() - interval '3 minutes') then
    select nombre, telefono into ajustador_record from public.usuarios where id = new.ajustador_id;
    perform net.http_post(
      url     := 'https://dwozudsdprnlgimluzup.supabase.co/functions/v1/notificar-ajustador',
      body    := json_build_object('telefono', ajustador_record.telefono,
                                   'folio', new.numero_siniestro,
                                   'nombre', ajustador_record.nombre)::jsonb,
      headers := '{"Content-Type":"application/json"}'::jsonb
    );
  end if;
  return new;
end $$;

create table public.eventkadt_events (
  id text primary key,
  event jsonb not null,
  revision integer not null default 1,
  created_at timestamptz not null default now()
);

alter table public.eventkadt_events enable row level security;
revoke all on public.eventkadt_events from public, anon, authenticated;

create schema if not exists eventkadt_private;
revoke all on schema eventkadt_private from public, anon, authenticated;

create function eventkadt_private.require_demo_code(demo_code text)
returns void
language plpgsql
set search_path = ''
as $$
declare expected text;
begin
  select decrypted_secret into expected
  from vault.decrypted_secrets where name = 'eventkadt_organiser_demo_code';
  if expected is null or expected = '' then
    raise sqlstate 'PT503' using message = 'Organiser access is not configured.';
  end if;
  if demo_code is null or pg_catalog.sha256(pg_catalog.convert_to(demo_code, 'UTF8'))
    <> pg_catalog.sha256(pg_catalog.convert_to(expected, 'UTF8')) then
    raise sqlstate 'PT401' using message = 'Invalid demo access code.';
  end if;
end;
$$;

create function eventkadt_private.is_localized(item jsonb)
returns boolean
language sql immutable
set search_path = ''
as $$
  select coalesce(jsonb_typeof(item -> 'en') = 'string'
    and jsonb_typeof(item -> 'sk') = 'string'
    and jsonb_typeof(item -> 'de') = 'string', false);
$$;

create function eventkadt_private.valid_event(data jsonb)
returns boolean
language plpgsql immutable
set search_path = ''
as $$
begin
  if not coalesce(
    jsonb_typeof(data -> 'title') = 'string' and length(trim(data ->> 'title')) between 1 and 200
    and jsonb_typeof(data -> 'date') = 'string' and (data ->> 'date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    and (data ->> 'attendees') ~ '^[0-9]{1,9}$' and jsonb_typeof(data -> 'attendees') = 'number'
    and (data ->> 'internationalGuests') ~ '^[0-9]{1,9}$' and jsonb_typeof(data -> 'internationalGuests') = 'number'
    and (data ->> 'announcementVersion') ~ '^[0-9]{1,9}$' and jsonb_typeof(data -> 'announcementVersion') = 'number'
    and jsonb_typeof(data -> 'organizers') = 'string'
    and eventkadt_private.is_localized(data -> 'description')
    and eventkadt_private.is_localized(data -> 'announcement')
    and jsonb_typeof(data -> 'languages') = 'array'
    and jsonb_typeof(data -> 'rooms') = 'array'
    and jsonb_typeof(data -> 'sessions') = 'array'
    and jsonb_typeof(data -> 'materials') = 'array',
    false
  ) then return false; end if;

  perform (data ->> 'date')::date;
  return jsonb_array_length(data -> 'languages') between 1 and 3
    and '["en","sk","de"]'::jsonb @> (data -> 'languages')
    and not exists (
      select 1 from jsonb_array_elements(data -> 'rooms') as r(item)
      cross join unnest(array['id','name','building','floor','equipment','mapUrl','floorPlanImageUrl']) as k(key)
      where jsonb_typeof(r.item -> k.key) is distinct from 'string'
    )
    and not exists (
      select 1 from jsonb_array_elements(data -> 'sessions') as s(item)
      where not coalesce(
        jsonb_typeof(s.item -> 'id') = 'string' and jsonb_typeof(s.item -> 'speaker') = 'string'
        and (s.item ->> 'start') ~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'
        and (s.item ->> 'end') ~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'
        and jsonb_typeof(s.item -> 'roomId') = 'string'
        and s.item ->> 'type' in ('main','breakout','break','lunch')
        and eventkadt_private.is_localized(s.item -> 'title')
        and eventkadt_private.is_localized(s.item -> 'description'),
        false
      )
    )
    and not exists (
      select 1 from jsonb_array_elements(data -> 'materials') as m(item)
      where not coalesce(
        jsonb_typeof(m.item -> 'id') = 'string' and jsonb_typeof(m.item -> 'title') = 'string'
        and jsonb_typeof(m.item -> 'url') = 'string' and m.item ->> 'type' in ('slides','photo','guide','other'),
        false
      )
    );
exception when invalid_datetime_format or datetime_field_overflow then
  return false;
end;
$$;

create function public.eventkadt_list()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'event', jsonb_build_object(
    'title', event -> 'title', 'date', event -> 'date', 'attendees', event -> 'attendees',
    'internationalGuests', event -> 'internationalGuests', 'organizers', event -> 'organizers',
    'description', event -> 'description', 'languages', event -> 'languages', 'sessions', event -> 'sessions',
    'materials', event -> 'materials', 'announcement', event -> 'announcement',
    'announcementVersion', event -> 'announcementVersion',
    'rooms', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', item -> 'id', 'name', item -> 'name', 'building', item -> 'building',
      'floor', item -> 'floor', 'mapUrl', item -> 'mapUrl', 'floorPlanImageUrl', item -> 'floorPlanImageUrl'
    ) order by position), '[]'::jsonb) from jsonb_array_elements(event -> 'rooms') with ordinality as r(item, position))
  )) order by created_at, id), '[]'::jsonb)
  from public.eventkadt_events;
$$;

create function public.eventkadt_list_for_organisers(demo_code text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform eventkadt_private.require_demo_code(demo_code);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'event', event, 'revision', revision)
    order by created_at, id), '[]'::jsonb) from public.eventkadt_events);
end;
$$;

create function public.eventkadt_write(demo_code text, operation text, event_id text, expected_revision integer, event_data jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare saved public.eventkadt_events;
begin
  perform eventkadt_private.require_demo_code(demo_code);
  if event_id is null or event_id !~ '^event-(default|[a-f0-9-]{36})$'
    or operation is null or operation not in ('create', 'update', 'delete') then
    raise sqlstate 'PT400' using message = 'Invalid event operation.';
  end if;
  if operation <> 'delete' and (pg_column_size(event_data) > 262144 or not eventkadt_private.valid_event(event_data)) then
    raise sqlstate 'PT400' using message = 'Invalid event data.';
  end if;

  case operation
    when 'create' then
      insert into public.eventkadt_events (id, event) values (event_id, event_data)
      on conflict (id) do nothing returning * into saved;
    when 'update' then
      update public.eventkadt_events set event = event_data, revision = revision + 1
      where id = event_id and revision = expected_revision returning * into saved;
    when 'delete' then
      delete from public.eventkadt_events where id = event_id and revision = expected_revision returning * into saved;
  end case;
  if not found then
    raise sqlstate 'PT409' using message = 'The event was changed or removed.';
  end if;
  if operation = 'delete' then return null; end if;
  return jsonb_build_object('id', saved.id, 'event', saved.event, 'revision', saved.revision);
end;
$$;

revoke all on function public.eventkadt_list() from public, anon, authenticated;
revoke all on function public.eventkadt_list_for_organisers(text) from public, anon, authenticated;
revoke all on function public.eventkadt_write(text, text, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.eventkadt_list() to anon, authenticated;
grant execute on function public.eventkadt_list_for_organisers(text) to anon, authenticated;
grant execute on function public.eventkadt_write(text, text, text, integer, jsonb) to anon, authenticated;

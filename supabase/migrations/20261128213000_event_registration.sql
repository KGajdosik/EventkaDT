create function eventkadt_private.valid_registration_fields(fields jsonb)
returns boolean
language plpgsql immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(fields) is distinct from 'array' then return false; end if;
  return jsonb_array_length(fields) <= 20
    and not exists (
      select 1 from jsonb_array_elements(fields) as f(field)
      where not coalesce(
        jsonb_typeof(field -> 'id') = 'string'
        and (field ->> 'id') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        and jsonb_typeof(field -> 'label') = 'string'
        and length(field ->> 'label') between 1 and 100 and (field ->> 'label') ~ '[^[:space:]]'
        and jsonb_typeof(field -> 'required') = 'boolean',
        false
      )
    )
    and jsonb_array_length(fields) = (
      select count(distinct field ->> 'id') from jsonb_array_elements(fields) as f(field)
    );
end;
$$;

revoke all on function eventkadt_private.valid_registration_fields(jsonb) from public, anon, authenticated;

alter table public.eventkadt_events add constraint eventkadt_valid_registration_fields check (
  not (event ? 'registrationFields')
  or eventkadt_private.valid_registration_fields(event -> 'registrationFields')
);

create table public.eventkadt_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id text not null references public.eventkadt_events(id) on delete cascade,
  submitted_at timestamptz not null default now(),
  answers jsonb not null
);

create index eventkadt_registrations_by_event on public.eventkadt_registrations (event_id, submitted_at desc, id);
alter table public.eventkadt_registrations enable row level security;
revoke all on table public.eventkadt_registrations from public, anon, authenticated;

create function public.eventkadt_register(event_id text, form_fields jsonb, answers jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  current_fields jsonb;
  snapshot jsonb;
begin
  select event -> 'registrationFields' into current_fields
  from public.eventkadt_events as e where e.id = event_id for share;

  if current_fields is null or current_fields = '[]'::jsonb or current_fields is distinct from form_fields then
    raise sqlstate 'PT409' using message = 'The registration form has changed or is closed.';
  end if;

  if jsonb_typeof(answers) is distinct from 'object' or pg_column_size(answers) > 65536 then
    raise sqlstate 'PT400' using message = 'Invalid registration answers.';
  end if;
  if (select count(*) from jsonb_object_keys(answers)) <> jsonb_array_length(current_fields)
    or exists (
      select 1 from jsonb_array_elements(current_fields) as f(field)
      where jsonb_typeof(answers -> (field ->> 'id')) is distinct from 'string'
        or length(answers ->> (field ->> 'id')) > 500
        or ((field -> 'required') = 'true'::jsonb and (answers ->> (field ->> 'id')) !~ '[^[:space:]]')
    ) then
    raise sqlstate 'PT400' using message = 'Invalid registration answers.';
  end if;

  select jsonb_agg(jsonb_build_object('label', field ->> 'label', 'value', btrim(answers ->> (field ->> 'id'))) order by position)
    into snapshot from jsonb_array_elements(current_fields) with ordinality as f(field, position);
  insert into public.eventkadt_registrations (event_id, answers) values (event_id, snapshot);
end;
$$;

create function public.eventkadt_list_registrations(event_id text, demo_code text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform eventkadt_private.require_demo_code(demo_code);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'submittedAt', r.submitted_at, 'answers', r.answers)
    order by r.submitted_at desc, r.id), '[]'::jsonb)
    from public.eventkadt_registrations as r where r.event_id = $1);
end;
$$;

revoke all on function public.eventkadt_register(text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.eventkadt_list_registrations(text, text) from public, anon, authenticated;
grant execute on function public.eventkadt_register(text, jsonb, jsonb) to anon, authenticated;
grant execute on function public.eventkadt_list_registrations(text, text) to anon, authenticated;

create or replace function public.eventkadt_list()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'event', jsonb_build_object(
    'title', event -> 'title', 'date', event -> 'date', 'attendees', event -> 'attendees',
    'internationalGuests', event -> 'internationalGuests', 'organizers', event -> 'organizers',
    'description', event -> 'description', 'languages', event -> 'languages',
    'attendanceMode', case when event ->> 'attendanceMode' in ('online', 'hybrid')
      then event ->> 'attendanceMode' else 'onsite' end,
    'registrationFields', coalesce(event -> 'registrationFields', '[]'::jsonb),
    'sessions', (select coalesce(jsonb_agg(case when event ->> 'attendanceMode' in ('online', 'hybrid')
      then item else item - 'joinUrl' end order by position), '[]'::jsonb)
      from jsonb_array_elements(event -> 'sessions') with ordinality as s(item, position)),
    'materials', event -> 'materials', 'announcement', event -> 'announcement',
    'announcementVersion', event -> 'announcementVersion',
    'rooms', case when event ->> 'attendanceMode' = 'online' then '[]'::jsonb
      else (select coalesce(jsonb_agg(jsonb_build_object(
        'id', item -> 'id', 'name', item -> 'name', 'building', item -> 'building',
        'floor', item -> 'floor', 'mapUrl', item -> 'mapUrl', 'floorPlanImageUrl', item -> 'floorPlanImageUrl'
      ) order by position), '[]'::jsonb) from jsonb_array_elements(event -> 'rooms') with ordinality as r(item, position))
    end
  )) order by created_at, id), '[]'::jsonb)
  from public.eventkadt_events;
$$;

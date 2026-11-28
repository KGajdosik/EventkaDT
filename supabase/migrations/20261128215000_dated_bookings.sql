create function eventkadt_private.booking_dates(data jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(data -> 'eventDates', jsonb_build_array(
    jsonb_build_object('date', data ->> 'date', 'label', '', 'capacity', null)
  ));
$$;

create function eventkadt_private.valid_booking_dates(data jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare dates jsonb := eventkadt_private.booking_dates(data);
begin
  if jsonb_typeof(dates) is distinct from 'array' then return false; end if;
  return jsonb_array_length(dates) between 1 and 30
    and (dates -> 0 ->> 'date') is not distinct from (data ->> 'date')
    and jsonb_array_length(dates) = (
      select count(distinct item ->> 'date') from jsonb_array_elements(dates) as d(item)
    )
    and not exists (
      select 1 from jsonb_array_elements(dates) as d(item)
      where not coalesce(
        jsonb_typeof(item -> 'date') = 'string' and (item ->> 'date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        and ((item ->> 'date')::date)::text = (item ->> 'date')
        and jsonb_typeof(item -> 'label') = 'string' and length(item ->> 'label') <= 100
        and (item -> 'capacity' = 'null'::jsonb or (
          jsonb_typeof(item -> 'capacity') = 'number' and (item ->> 'capacity') ~ '^[0-9]{1,5}$'
          and (item ->> 'capacity')::int between 1 and 10000
        )), false
      )
    );
exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation or numeric_value_out_of_range then
  return false;
end;
$$;

create or replace function eventkadt_private.valid_registration_fields(fields jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare field jsonb; choices jsonb;
begin
  if jsonb_typeof(fields) is distinct from 'array' or jsonb_array_length(fields) > 20 then return false; end if;
  for field in select value from jsonb_array_elements(fields) loop
    if not coalesce(
      jsonb_typeof(field -> 'id') = 'string' and (field ->> 'id') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      and jsonb_typeof(field -> 'label') = 'string' and length(field ->> 'label') between 1 and 100
      and (field ->> 'label') ~ '[^[:space:]]' and jsonb_typeof(field -> 'required') = 'boolean'
      and (not (field ? 'type') or (field ->> 'type') in ('text', 'email', 'checkbox', 'choice')),
      false
    ) then return false; end if;
    if field ->> 'type' = 'choice' then
      choices := field -> 'options';
      if jsonb_typeof(choices) is distinct from 'array' then return false; end if;
      if jsonb_array_length(choices) not between 2 and 12 or exists (
        select 1 from jsonb_array_elements(choices) as c(item)
        where jsonb_typeof(item) <> 'string' or length(item #>> '{}') > 100 or (item #>> '{}') !~ '[^[:space:]]'
      ) or jsonb_array_length(choices) <> (select count(distinct value) from jsonb_array_elements(choices)) then
        return false;
      end if;
    end if;
  end loop;
  return jsonb_array_length(fields) = (select count(distinct value ->> 'id') from jsonb_array_elements(fields));
end;
$$;

alter table public.eventkadt_events add constraint eventkadt_valid_booking_dates
  check (eventkadt_private.valid_booking_dates(event));

alter table public.eventkadt_registrations
  add column event_date date,
  add column booking_email text,
  add column code_hash bytea unique,
  add column status text not null default 'confirmed' check (status in ('confirmed', 'waitlisted', 'cancelled'));

create index eventkadt_registrations_booking_queue
  on public.eventkadt_registrations (event_id, event_date, status, submitted_at, id);

create table public.eventkadt_promotion_outbox (
  registration_id uuid primary key references public.eventkadt_registrations(id) on delete cascade,
  recipient text not null,
  queued_at timestamptz not null default now()
);
alter table public.eventkadt_promotion_outbox enable row level security;
revoke all on table public.eventkadt_promotion_outbox from public, anon, authenticated;

create function eventkadt_private.promote_bookings(target_event text, target_date date, capacity int)
returns void language sql set search_path = '' as $$
  with queued as (
    select id from public.eventkadt_registrations
    where event_id = target_event and event_date = target_date and status = 'waitlisted'
    order by submitted_at, id
    limit case when capacity is null then null else greatest(0, capacity - (
      select count(*) from public.eventkadt_registrations
      where event_id = target_event and event_date = target_date and status = 'confirmed'
    )) end
  ), promoted as (
    update public.eventkadt_registrations as r set status = 'confirmed'
    from queued where r.id = queued.id returning r.id, r.booking_email
  )
  insert into public.eventkadt_promotion_outbox (registration_id, recipient)
  select id, booking_email from promoted on conflict (registration_id) do nothing;
$$;

create function eventkadt_private.reconcile_booking_dates()
returns trigger language plpgsql set search_path = '' as $$
declare dates jsonb := eventkadt_private.booking_dates(new.event); item jsonb;
begin
  if dates = eventkadt_private.booking_dates(old.event) then return new; end if;
  if exists (
    select 1 from public.eventkadt_registrations as r
    where r.event_id = new.id and r.event_date is not null and r.status <> 'cancelled'
    and not exists (select 1 from jsonb_array_elements(dates) as d(value) where value ->> 'date' = r.event_date::text)
  ) then raise sqlstate 'PT422' using message = 'A date has active bookings.'; end if;
  for item in select value from jsonb_array_elements(dates) loop
    perform eventkadt_private.promote_bookings(new.id, (item ->> 'date')::date, (item ->> 'capacity')::int);
  end loop;
  return new;
end;
$$;

create trigger eventkadt_reconcile_booking_dates after update of event on public.eventkadt_events
for each row execute function eventkadt_private.reconcile_booking_dates();

drop function public.eventkadt_register(text, jsonb, jsonb);

create function public.eventkadt_register(event_id text, event_date date, form_fields jsonb, answers jsonb, booking_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  data jsonb;
  dated_slot jsonb;
  fields jsonb;
  field jsonb;
  answer text;
  email_field text;
  snapshot jsonb;
  private_code uuid := gen_random_uuid();
  booking_status text := 'confirmed';
  seats int;
  email_pattern constant text := '^[^@[:space:]]+@[^@[:space:]]+$';
begin
  select event into data from public.eventkadt_events as e where e.id = $1 for update;
  fields := data -> 'registrationFields';
  select value into dated_slot from jsonb_array_elements(eventkadt_private.booking_dates(data)) as d(value)
    where value ->> 'date' = $2::text;
  if dated_slot is null or fields is null or fields = '[]'::jsonb or fields is distinct from form_fields then
    raise sqlstate 'PT409' using message = 'The registration form or date has changed.';
  end if;
  if jsonb_typeof(answers) is distinct from 'object' or pg_column_size(answers) > 65536
    or booking_email is null or length(booking_email) > 254 or booking_email !~ email_pattern then
    raise sqlstate 'PT400' using message = 'Invalid registration answers.';
  end if;
  if (select count(*) from jsonb_object_keys(answers)) <> jsonb_array_length(fields) then
    raise sqlstate 'PT400' using message = 'Unexpected registration fields.';
  end if;
  for field in select value from jsonb_array_elements(fields) loop
    answer := answers ->> (field ->> 'id');
    if jsonb_typeof(answers -> (field ->> 'id')) is distinct from 'string' or length(answer) > 500
      or (field -> 'required' = 'true'::jsonb and answer !~ '[^[:space:]]')
      or (field ->> 'type' = 'checkbox' and (answer not in ('true', 'false') or (field -> 'required' = 'true'::jsonb and answer <> 'true')))
      or (field ->> 'type' = 'choice' and answer <> '' and not (field -> 'options' ? answer))
      or (field ->> 'type' = 'email' and answer <> '' and (length(answer) > 254 or answer !~ email_pattern)) then
      raise sqlstate 'PT400' using message = 'Invalid registration answer.';
    end if;
    if email_field is null and field ->> 'type' = 'email' and field -> 'required' = 'true'::jsonb then
      email_field := field ->> 'id';
    end if;
  end loop;
  if email_field is not null and booking_email is distinct from (answers ->> email_field) then
    raise sqlstate 'PT400' using message = 'Invalid booking email.';
  end if;

  seats := (dated_slot ->> 'capacity')::int;
  if seats is not null and (select count(*) from public.eventkadt_registrations as r
    where r.event_id = $1 and r.event_date = $2 and r.status = 'confirmed') >= seats then
    booking_status := 'waitlisted';
  end if;
  select jsonb_agg(jsonb_build_object('label', item ->> 'label', 'value', btrim(answers ->> (item ->> 'id'))) order by position)
    into snapshot from jsonb_array_elements(fields) with ordinality as f(item, position);
  if email_field is null then
    snapshot := snapshot || jsonb_build_array(jsonb_build_object('label', 'Booking email', 'value', booking_email));
  end if;
  insert into public.eventkadt_registrations (event_id, event_date, answers, booking_email, code_hash, status)
  values ($1, $2, snapshot, $5, sha256(convert_to(private_code::text, 'UTF8')), booking_status);
  return jsonb_build_object('date', $2, 'status', booking_status, 'code', private_code);
end;
$$;

create function public.eventkadt_manage_booking(event_id text, booking_code text, cancel_booking boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare data jsonb; booking public.eventkadt_registrations; seats int;
begin
  select event into data from public.eventkadt_events as e where e.id = $1 for update;
  select r.* into booking from public.eventkadt_registrations as r
    where r.event_id = $1 and r.code_hash = sha256(convert_to($2, 'UTF8'));
  if not found then raise sqlstate 'PT404' using message = 'Booking not found.'; end if;
  if cancel_booking and booking.status <> 'cancelled' then
    update public.eventkadt_registrations set status = 'cancelled' where id = booking.id;
    delete from public.eventkadt_promotion_outbox where registration_id = booking.id;
    if booking.status = 'confirmed' then
      select (value ->> 'capacity')::int into seats from jsonb_array_elements(eventkadt_private.booking_dates(data))
        where value ->> 'date' = booking.event_date::text;
      perform eventkadt_private.promote_bookings($1, booking.event_date, seats);
    end if;
    booking.status := 'cancelled';
  end if;
  return jsonb_build_object('date', booking.event_date, 'status', booking.status);
end;
$$;

create function public.eventkadt_booking_availability(event_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('date', counts.event_date, 'confirmed', counts.confirmed)), '[]'::jsonb)
  from (select r.event_date, count(*) as confirmed from public.eventkadt_registrations as r
    where r.event_id = $1 and r.event_date is not null and r.status = 'confirmed' group by r.event_date) as counts;
$$;

create or replace function public.eventkadt_list_registrations(event_id text, demo_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform eventkadt_private.require_demo_code(demo_code);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'submittedAt', r.submitted_at,
    'date', r.event_date, 'status', r.status, 'answers', r.answers) order by r.submitted_at desc, r.id), '[]'::jsonb)
    from public.eventkadt_registrations as r where r.event_id = $1);
end;
$$;

revoke all on function eventkadt_private.booking_dates(jsonb), eventkadt_private.valid_booking_dates(jsonb),
  eventkadt_private.promote_bookings(text, date, int), eventkadt_private.reconcile_booking_dates() from public, anon, authenticated;
revoke all on function public.eventkadt_register(text, date, jsonb, jsonb, text), public.eventkadt_manage_booking(text, text, boolean),
  public.eventkadt_booking_availability(text) from public, anon, authenticated;
grant execute on function public.eventkadt_register(text, date, jsonb, jsonb, text), public.eventkadt_manage_booking(text, text, boolean),
  public.eventkadt_booking_availability(text) to anon, authenticated;

create or replace function public.eventkadt_list()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'event', jsonb_build_object(
    'title', event -> 'title', 'date', event -> 'date', 'attendees', event -> 'attendees',
    'internationalGuests', event -> 'internationalGuests', 'organizers', event -> 'organizers',
    'description', event -> 'description', 'languages', event -> 'languages',
    'attendanceMode', case when event ->> 'attendanceMode' in ('online', 'hybrid')
      then event ->> 'attendanceMode' else 'onsite' end,
    'registrationFields', coalesce(event -> 'registrationFields', '[]'::jsonb),
    'eventDates', eventkadt_private.booking_dates(event),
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

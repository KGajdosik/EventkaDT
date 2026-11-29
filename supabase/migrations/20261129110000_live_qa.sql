alter table public.eventkadt_events add constraint eventkadt_valid_live_qa_url check (
  not (event ? 'liveQaUrl')
  or (
    jsonb_typeof(event -> 'liveQaUrl') = 'string'
    and length(event ->> 'liveQaUrl') <= 2048
    and (event ->> 'liveQaUrl') ~ '^https://[^/@?#[:space:][:cntrl:]]+([/?#][^[:space:][:cntrl:]]*)?$'
    and strpos(event ->> 'liveQaUrl', chr(92)) = 0
  )
);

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
  ) || case when event ? 'eventiloUrl' then jsonb_build_object('eventiloUrl', event -> 'eventiloUrl')
    else '{}'::jsonb end
    || case when event ? 'liveQaUrl' then jsonb_build_object('liveQaUrl', event -> 'liveQaUrl')
    else '{}'::jsonb end
    || case when jsonb_typeof(event -> 'organiserContacts') = 'array' then jsonb_build_object('organiserContacts', (
      select coalesce(jsonb_agg(jsonb_build_object('name', item -> 'name', 'email', item -> 'email')
        order by position), '[]'::jsonb)
      from jsonb_array_elements(event -> 'organiserContacts') with ordinality as c(item, position)
      where jsonb_typeof(item -> 'name') = 'string' and trim(item ->> 'name') <> ''
        and jsonb_typeof(item -> 'email') = 'string'
    )) else '{}'::jsonb end) order by created_at, id), '[]'::jsonb)
  from public.eventkadt_events;
$$;

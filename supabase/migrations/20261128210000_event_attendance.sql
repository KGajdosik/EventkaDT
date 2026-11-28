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

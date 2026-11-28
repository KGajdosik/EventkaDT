create table eventkadt_private.material_files (
  event_id text not null references public.eventkadt_events(id) on delete cascade deferrable initially deferred,
  id text not null,
  content bytea not null check (octet_length(content) between 1 and 10485760),
  primary key (event_id, id)
);

alter table eventkadt_private.material_files enable row level security;
revoke all on eventkadt_private.material_files from public, anon, authenticated;

create function eventkadt_private.reconcile_material_files()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from jsonb_array_elements(new.event -> 'materials') as m(item)
    where item ? 'file' and not coalesce(
      jsonb_typeof(item -> 'file') = 'object'
      and jsonb_typeof(item -> 'file' -> 'id') = 'string'
      and (item -> 'file' ->> 'id') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      and jsonb_typeof(item -> 'file' -> 'name') = 'string'
      and length(item -> 'file' ->> 'name') between 1 and 255
      and lower(substring(item -> 'file' ->> 'name' from '\.([^.]+)$')) = any (
        case item ->> 'type'
          when 'slides' then array['pdf','ppt','pptx','odp','key']
          when 'photo' then array['jpg','jpeg','png','webp','gif','heic','heif','tif','tiff','avif','bmp']
          when 'guide' then array['pdf','doc','docx','odt','rtf','txt']
          when 'other' then array['pdf','doc','docx','odt','rtf','txt','ppt','pptx','odp','key',
            'jpg','jpeg','png','webp','gif','heic','heif','tif','tiff','avif','bmp',
            'xls','xlsx','ods','csv','zip','mp3','wav','m4a','mp4','mov','webm']
        end
      )
      and exists (select 1 from eventkadt_private.material_files f
        where f.event_id = new.id and f.id = item -> 'file' ->> 'id'),
      false
    )
  ) then
    raise sqlstate 'PT400' using message = 'Invalid or missing material file.';
  end if;

  delete from eventkadt_private.material_files f where f.event_id = new.id and not exists (
    select 1 from jsonb_array_elements(new.event -> 'materials') as m(item)
    where f.id = item -> 'file' ->> 'id'
  );
  return new;
end;
$$;

create trigger reconcile_material_files
after insert or update of event on public.eventkadt_events
for each row execute function eventkadt_private.reconcile_material_files();

create function public.eventkadt_write_with_materials(
  demo_code text, operation text, event_id text, expected_revision integer, event_data jsonb, uploads jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare upload jsonb;
declare bytes bytea;
declare total_bytes int := 0;
begin
  perform eventkadt_private.require_demo_code(demo_code);
  if not coalesce(operation in ('create', 'update') and jsonb_typeof(uploads) = 'array'
    and jsonb_typeof(event_data -> 'materials') = 'array', false) then
    raise sqlstate 'PT400' using message = 'Invalid material upload.';
  end if;
  -- Allow base64 padding per file; enforce the exact limit on decoded bytes below.
  if (select coalesce(sum(greatest(length(item ->> 'data') - 4, 0)), 0)
    from jsonb_array_elements(uploads) as u(item)) > 27962028 then
    raise sqlstate 'PT400' using message = 'Material uploads exceed 20 MB per save.';
  end if;

  for upload in select value from jsonb_array_elements(uploads) loop
    if not coalesce(
      jsonb_typeof(upload -> 'id') = 'string'
      and (upload ->> 'id') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      and jsonb_typeof(upload -> 'data') = 'string'
      and length(upload ->> 'data') between 4 and 13981016
      and exists (select 1 from jsonb_array_elements(event_data -> 'materials') as m(item)
        where item -> 'file' ->> 'id' = upload ->> 'id'),
      false
    ) then
      raise sqlstate 'PT400' using message = 'Invalid material upload.';
    end if;
    bytes := decode(upload ->> 'data', 'base64');
    total_bytes := total_bytes + octet_length(bytes);
    if octet_length(bytes) not between 1 and 10485760 or total_bytes > 20971520 then
      raise sqlstate 'PT400' using message = 'Material uploads exceed the 10 MB per file or 20 MB per save limit.';
    end if;
    insert into eventkadt_private.material_files (event_id, id, content) values ($3, upload ->> 'id', bytes);
  end loop;

  -- The deferred foreign key allows files to be staged before a new event exists.
  return public.eventkadt_write($1, $2, $3, $4, $5);
exception
  when invalid_parameter_value or unique_violation then
    raise sqlstate 'PT400' using message = 'Invalid or duplicate material upload.';
end;
$$;

create function public.eventkadt_material_file(event_id text, file_id text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare content bytea;
begin
  select f.content into content from eventkadt_private.material_files f
  join public.eventkadt_events e on e.id = f.event_id
  where f.event_id = $1 and f.id = $2 and exists (
    select 1 from jsonb_array_elements(e.event -> 'materials') as m(item)
    where item -> 'file' ->> 'id' = f.id
  );
  if not found then
    raise sqlstate 'PT404' using message = 'This file is no longer available.';
  end if;
  return encode(content, 'base64');
end;
$$;

revoke all on function eventkadt_private.reconcile_material_files(),
  public.eventkadt_write_with_materials(text, text, text, integer, jsonb, jsonb),
  public.eventkadt_material_file(text, text) from public, anon, authenticated;
grant execute on function public.eventkadt_write_with_materials(text, text, text, integer, jsonb, jsonb),
  public.eventkadt_material_file(text, text) to anon, authenticated;

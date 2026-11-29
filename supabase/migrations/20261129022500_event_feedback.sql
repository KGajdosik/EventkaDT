create table eventkadt_private.feedback_invitations (
  token_hash bytea primary key,
  event_id text not null references public.eventkadt_events(id) on delete cascade,
  feedback_id uuid not null unique default gen_random_uuid(),
  body text check (char_length(body) between 1 and 2000 and body !~ '^[[:space:]]*$'),
  submitted_at timestamptz
);

alter table eventkadt_private.feedback_invitations enable row level security;
revoke all on eventkadt_private.feedback_invitations from public, anon, authenticated;
create index eventkadt_feedback_by_event on eventkadt_private.feedback_invitations (event_id, submitted_at desc)
  where body is not null;

create function public.eventkadt_issue_feedback_invitations(event_id text, demo_code text, token_hashes text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  title text;
  pending jsonb;
begin
  perform eventkadt_private.require_demo_code($2);
  select e.event ->> 'title' into title from public.eventkadt_events e where e.id = $1 for key share;
  if not found then raise sqlstate 'PT404' using message = 'Event not found.'; end if;
  if coalesce(cardinality($3), 0) not between 1 and 50
    or exists (select 1 from unnest($3) h where h is null or h !~ '^[a-f0-9]{64}$') then
    raise sqlstate 'PT400' using message = 'Invalid feedback invitations.';
  end if;

  insert into eventkadt_private.feedback_invitations (token_hash, event_id)
    select decode(h, 'hex'), $1 from unnest($3) h order by h on conflict do nothing;
  select coalesce(jsonb_agg(encode(i.token_hash, 'hex')), '[]'::jsonb) into pending
    from eventkadt_private.feedback_invitations i
    where i.event_id = $1 and i.body is null and i.token_hash in (select decode(h, 'hex') from unnest($3) h);
  return jsonb_build_object('title', title, 'pending', pending);
end;
$$;

create function public.eventkadt_list_feedback(event_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.feedback_id, 'body', i.body)
    order by i.submitted_at desc, i.feedback_id), '[]'::jsonb)
  from eventkadt_private.feedback_invitations i where i.event_id = $1 and i.body is not null;
$$;

create function public.eventkadt_submit_feedback(event_id text, invitation_token text, feedback_body text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  message_body text := btrim($3);
begin
  if $2 is null or $2 !~ '^[a-f0-9]{64}$' then
    raise sqlstate 'PT403' using message = 'Invalid feedback invitation.';
  end if;
  if message_body is null or char_length(message_body) not between 1 and 2000 or message_body ~ '^[[:space:]]*$' then
    raise sqlstate 'PT400' using message = 'Enter feedback of 1 to 2000 characters.';
  end if;
  update eventkadt_private.feedback_invitations i set body = message_body, submitted_at = now()
    where i.event_id = $1 and i.token_hash = sha256(convert_to($2, 'UTF8')) and i.body is null;
  if not found then
    raise sqlstate 'PT403' using message = 'Invalid or already used feedback invitation.';
  end if;
  return true;
end;
$$;

revoke all on function public.eventkadt_issue_feedback_invitations(text, text, text[]),
  public.eventkadt_list_feedback(text), public.eventkadt_submit_feedback(text, text, text) from public, anon, authenticated;
grant execute on function public.eventkadt_issue_feedback_invitations(text, text, text[]) to service_role;
grant execute on function public.eventkadt_list_feedback(text), public.eventkadt_submit_feedback(text, text, text) to anon, authenticated;

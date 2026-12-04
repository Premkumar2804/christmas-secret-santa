-- Atomic registration, used by self-registration (/api/register) and the admin Excel import.
-- Timing rules use the database clock (now()), never the browser's.
create or replace function public.register_participant(
  p_user_id uuid, p_event uuid, p_by_admin boolean,
  p_email text, p_full_name text, p_phone text, p_country text, p_state text,
  p_city text, p_address text, p_postal_code text, p_gift_preferences text
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_event events%rowtype; v_pid uuid; v_email text := lower(trim(p_email));
begin
  select * into v_event from events where id = p_event for update;   -- serializes with finalize_event
  if not found then raise exception 'event_not_found'; end if;
  if v_event.finalized_at is not null then raise exception 'registration_closed'; end if;
  if not p_by_admin and (
       not v_event.registration_open
       or (v_event.registration_opens_at is not null and now() < v_event.registration_opens_at)
       or (v_event.registration_closes_at is not null and now() > v_event.registration_closes_at)) then
    raise exception 'registration_closed';
  end if;
  if exists (select 1 from event_participants where event_id = p_event and user_id = p_user_id and status = 'registered') then
    raise exception 'already_registered';
  end if;

  begin
    if p_by_admin then
      -- an admin import never overwrites details a person already entered themselves
      insert into profiles (id, full_name, email, phone, country, state, city, address, postal_code, gift_preferences)
      values (p_user_id, trim(p_full_name), v_email, trim(p_phone), trim(p_country), trim(p_state), trim(p_city),
              trim(p_address), trim(p_postal_code), nullif(trim(p_gift_preferences), ''))
      on conflict (id) do nothing;
    else
      insert into profiles (id, full_name, email, phone, country, state, city, address, postal_code, gift_preferences)
      values (p_user_id, trim(p_full_name), v_email, trim(p_phone), trim(p_country), trim(p_state), trim(p_city),
              trim(p_address), trim(p_postal_code), nullif(trim(p_gift_preferences), ''))
      on conflict (id) do update set full_name = excluded.full_name, phone = excluded.phone,
        country = excluded.country, state = excluded.state, city = excluded.city, address = excluded.address,
        postal_code = excluded.postal_code, gift_preferences = excluded.gift_preferences;
    end if;
  exception when unique_violation then
    raise exception 'email_in_use';
  end;

  insert into event_participants (event_id, user_id, status) values (p_event, p_user_id, 'registered')
  on conflict (event_id, user_id) do update set status = 'registered', registered_at = now()
  returning id into v_pid;

  insert into audit_logs (event_id, actor_id, action, entity, entity_id, metadata)
  values (p_event, p_user_id, case when p_by_admin then 'participant_imported' else 'participant_registered' end,
          'participant', v_pid::text, '{}'::jsonb);
  return v_pid;
end $$;

revoke execute on function public.register_participant(uuid,uuid,boolean,text,text,text,text,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.register_participant(uuid,uuid,boolean,text,text,text,text,text,text,text,text,text)
  to service_role;

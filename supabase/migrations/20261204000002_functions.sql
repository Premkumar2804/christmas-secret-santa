-- Helpers, integrity triggers, and the transactional core: finalize_event, select_gift, admin_reset_selection.

-- ------------------------------------------------------------ role helpers (used by RLS)
create or replace function public.is_event_admin(p_event uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from event_admins where event_id = p_event and user_id = auth.uid());
$$;

create or replace function public.is_event_participant(p_event uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from event_participants
                 where event_id = p_event and user_id = auth.uid() and status = 'registered');
$$;

-- ------------------------------------------------------------ integrity triggers
-- 1. A selection can never pair a giver with their own name (defence in depth).
create or replace function public.gift_selections_no_self()
returns trigger language plpgsql as $$
declare v_recipient uuid;
begin
  select recipient_participant_id into v_recipient from gift_assignments where gift_id = new.gift_id;
  if v_recipient is null then raise exception 'gift_has_no_assignment'; end if;
  if v_recipient = new.giver_participant_id then raise exception 'self_assignment_forbidden'; end if;
  return new;
end $$;
create trigger gift_selections_no_self before insert on public.gift_selections
  for each row execute function public.gift_selections_no_self();

-- 2. Selections are permanent unless an authorized admin reset sets the transaction-local flag.
create or replace function public.gift_selections_immutable()
returns trigger language plpgsql as $$
begin
  if current_setting('app.admin_reset', true) = 'on' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  -- the only permitted update: stamping the first-viewed timestamp
  if tg_op = 'UPDATE'
     and new.id = old.id and new.event_id = old.event_id and new.gift_id = old.gift_id
     and new.giver_participant_id = old.giver_participant_id and new.selected_at = old.selected_at then
    return new;
  end if;
  raise exception 'selection_is_permanent';
end $$;
create trigger gift_selections_immutable before update or delete on public.gift_selections
  for each row execute function public.gift_selections_immutable();

-- 3. Contents of a box that has been selected can never change.
create or replace function public.gift_assignments_locked_when_selected()
returns trigger language plpgsql as $$
begin
  if exists (select 1 from gift_selections where gift_id = old.gift_id)
     and current_setting('app.admin_reset', true) is distinct from 'on' then
    raise exception 'assignment_locked';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger gift_assignments_locked before update or delete on public.gift_assignments
  for each row execute function public.gift_assignments_locked_when_selected();

-- ------------------------------------------------------------ finalize_event
-- Freezes the participant list, creates one numbered box per participant (dynamic count),
-- and fills the boxes with a random permutation of participants. The permutation may
-- contain "self" boxes; select_gift() silently repairs those at pick time (lazy swap).
create or replace function public.finalize_event(p_actor uuid, p_event uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare v_event events%rowtype; v_n integer;
begin
  if not exists (select 1 from event_admins where event_id = p_event and user_id = p_actor) then
    raise exception 'forbidden';
  end if;
  select * into v_event from events where id = p_event for update;
  if not found then raise exception 'event_not_found'; end if;
  if v_event.finalized_at is not null then raise exception 'already_finalized'; end if;
  if v_event.registration_open then raise exception 'close_registration_first'; end if;

  select count(*) into v_n from event_participants where event_id = p_event and status = 'registered';
  if v_n < 2 then raise exception 'need_at_least_two_participants'; end if;

  with parts as materialized (
    select id, row_number() over (order by random()) as rn
    from event_participants where event_id = p_event and status = 'registered'
  ), boxes as (
    insert into gift_numbers (event_id, number)
    select p_event, rn from parts returning id, number
  )
  insert into gift_assignments (gift_id, event_id, recipient_participant_id)
  select boxes.id, p_event, parts.id from boxes join parts on parts.rn = boxes.number;

  insert into event_settings (event_id) values (p_event) on conflict do nothing;
  update events set finalized_at = now() where id = p_event;
  insert into audit_logs (event_id, actor_id, action, metadata)
    values (p_event, p_actor, 'event_finalized', jsonb_build_object('gift_count', v_n));
  return v_n;
end $$;

-- ------------------------------------------------------------ select_gift (lazy-swap matching)
-- Invariant: let P = participants who have not picked, C = recipients in unselected boxes (|P| = |C| = k).
-- A perfect matching P -> C with nobody matched to themselves exists unless k = 1 and the last
-- participant's name is the last box. For k >= 2 it always exists (complete bipartite graph minus a matching).
-- So the only dangerous move is leaving exactly one person with exactly their own box (k = 2 -> 1).
-- When the picked box would break the rules, its hidden contents are silently swapped with another
-- unselected box. The caller never learns that a swap happened.
create or replace function public.select_gift(p_user_id uuid, p_event uuid, p_gift_number integer)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_event events%rowtype;
  v_me uuid;
  v_gift uuid;
  v_k integer;
  v_c0 uuid;       -- current contents of the picked box
  v_q uuid;        -- when k = 2: the other remaining participant
  v_h uuid;        -- swap partner box
  v_c1 uuid;       -- swap partner's contents
  v_ok boolean;
begin
  -- Serialize all selections for this event: no simultaneous-pick conflicts.
  select * into v_event from events where id = p_event for update;
  if not found then raise exception 'event_not_found'; end if;
  if v_event.finalized_at is null then raise exception 'not_finalized'; end if;
  if not v_event.selection_open
     or (v_event.selection_opens_at is not null and now() < v_event.selection_opens_at)
     or (v_event.selection_closes_at is not null and now() > v_event.selection_closes_at) then
    raise exception 'selection_closed';
  end if;

  select id into v_me from event_participants
   where event_id = p_event and user_id = p_user_id and status = 'registered';
  if v_me is null then raise exception 'not_participant'; end if;
  if exists (select 1 from gift_selections where event_id = p_event and giver_participant_id = v_me) then
    raise exception 'already_selected';
  end if;

  select id into v_gift from gift_numbers where event_id = p_event and number = p_gift_number;
  if v_gift is null then raise exception 'gift_not_found'; end if;
  if exists (select 1 from gift_selections where gift_id = v_gift) then raise exception 'gift_taken'; end if;

  select count(*) into v_k from gift_numbers gn
   where gn.event_id = p_event
     and not exists (select 1 from gift_selections s where s.gift_id = gn.id);

  select recipient_participant_id into v_c0 from gift_assignments where gift_id = v_gift;

  if v_k = 2 then
    select ep.id into v_q from event_participants ep
     where ep.event_id = p_event and ep.status = 'registered' and ep.id <> v_me
       and not exists (select 1 from gift_selections s where s.giver_participant_id = ep.id);
  end if;

  -- Is the box's current content acceptable?
  v_ok := (v_c0 <> v_me);
  if v_ok and v_k = 2 then
    -- the leftover box would hold the other box's content; it must not be the last person
    select ga.recipient_participant_id into v_c1
      from gift_assignments ga join gift_numbers gn on gn.id = ga.gift_id
     where gn.event_id = p_event and gn.id <> v_gift
       and not exists (select 1 from gift_selections s where s.gift_id = gn.id);
    v_ok := (v_c1 <> v_q);
  end if;

  if not v_ok then
    select gn.id, ga.recipient_participant_id into v_h, v_c1
      from gift_numbers gn join gift_assignments ga on ga.gift_id = gn.id
     where gn.event_id = p_event and gn.id <> v_gift
       and not exists (select 1 from gift_selections s where s.gift_id = gn.id)
       and ga.recipient_participant_id <> v_me                -- new content for the picker is not themselves
       and (v_k > 2 or v_c0 <> v_q)                           -- leftover content is not the last person
     order by random() limit 1;
    if v_h is null then raise exception 'no_valid_assignment'; end if;

    update gift_assignments
       set recipient_participant_id = case when gift_id = v_gift then v_c1 else v_c0 end
     where gift_id in (v_gift, v_h);                          -- unique constraint is deferred
  end if;

  insert into gift_selections (event_id, gift_id, giver_participant_id) values (p_event, v_gift, v_me);
  -- Audit the action, never the recipient or whether a swap occurred.
  insert into audit_logs (event_id, actor_id, action, entity, entity_id, metadata)
    values (p_event, p_user_id, 'gift_selected', 'gift_number', p_gift_number::text, '{}'::jsonb);
  return p_gift_number;
end $$;

-- ------------------------------------------------------------ gift board (taken / mine, no identities)
create or replace function public.get_gift_board(p_event uuid)
returns table (gift_number integer, taken boolean, mine boolean)
language sql stable security definer set search_path = public as $$
  select gn.number,
         s.id is not null,
         coalesce(ep.user_id = auth.uid(), false)
    from gift_numbers gn
    left join gift_selections s on s.gift_id = gn.id
    left join event_participants ep on ep.id = s.giver_participant_id
   where gn.event_id = p_event
     and (public.is_event_participant(p_event) or public.is_event_admin(p_event))
   order by gn.number;
$$;

-- ------------------------------------------------------------ authorized admin reset
-- Removes one participant's selection; the box contents stay as they were.
-- (Feasibility holds: the freed box's content differs from the freed participant.)
create or replace function public.admin_reset_selection(p_actor uuid, p_event uuid, p_participant uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_gift_number integer;
begin
  if not exists (select 1 from event_admins where event_id = p_event and user_id = p_actor) then
    raise exception 'forbidden';
  end if;
  perform 1 from events where id = p_event for update;
  perform set_config('app.admin_reset', 'on', true);          -- transaction-local
  delete from gift_selections s using gift_numbers gn
   where s.gift_id = gn.id and s.event_id = p_event and s.giver_participant_id = p_participant
   returning gn.number into v_gift_number;
  if v_gift_number is null then raise exception 'no_selection_to_reset'; end if;
  insert into audit_logs (event_id, actor_id, action, entity, entity_id)
    values (p_event, p_actor, 'selection_reset', 'participant', p_participant::text);
end $$;

-- ------------------------------------------------------------ execute privileges
revoke execute on function public.finalize_event(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.select_gift(uuid, uuid, integer) from public, anon, authenticated;
revoke execute on function public.admin_reset_selection(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.finalize_event(uuid, uuid) to service_role;
grant execute on function public.select_gift(uuid, uuid, integer) to service_role;
grant execute on function public.admin_reset_selection(uuid, uuid, uuid) to service_role;
revoke execute on function public.get_gift_board(uuid) from public, anon;
grant execute on function public.get_gift_board(uuid) to authenticated;

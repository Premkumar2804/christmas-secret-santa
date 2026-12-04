-- Row Level Security.
-- Model: browsers (anon/authenticated) get the minimum. All writes other than a user's own profile
-- go through server routes using the service role, after the server has authenticated the caller.
-- The secret mapping (gift_assignments) has RLS on, NO policies, and no grants: only the service role
-- (server-only) can read it. There are no views over it.

alter table public.events enable row level security;
alter table public.event_settings enable row level security;
alter table public.event_admins enable row level security;
alter table public.profiles enable row level security;
alter table public.event_participants enable row level security;
alter table public.gift_numbers enable row level security;
alter table public.gift_assignments enable row level security;
alter table public.gift_selections enable row level security;
alter table public.audit_logs enable row level security;
alter table public.address_access_logs enable row level security;

-- Strip Supabase's default broad grants, then add back only what is needed.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- events: public read (needed by the landing page countdown and the /register page). No secrets inside.
grant select on public.events to anon, authenticated;
create policy events_read on public.events for select to anon, authenticated using (true);

-- event_settings: reveal SCHEDULE is visible to participants/admins (for countdowns).
-- It holds times and modes only, never recipient data. Authorization is still checked server-side.
grant select on public.event_settings to authenticated;
create policy event_settings_read on public.event_settings for select to authenticated
  using (public.is_event_participant(event_id) or public.is_event_admin(event_id));

-- event_admins: you can see your own admin rows.
grant select on public.event_admins to authenticated;
create policy event_admins_self on public.event_admins for select to authenticated
  using (user_id = auth.uid());

-- profiles: a user manages only their own row. Admins read profiles of participants in their events.
grant select, insert, update on public.profiles to authenticated;
create policy profiles_self_read on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_self_insert on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid()
    and not exists (  -- editing is blocked once any of the user's events passed its lock date
      select 1 from public.event_participants ep join public.events e on e.id = ep.event_id
       where ep.user_id = auth.uid() and e.profile_lock_at is not null and now() >= e.profile_lock_at));
create policy profiles_admin_read on public.profiles for select to authenticated
  using (exists (
    select 1 from public.event_participants ep
     where ep.user_id = profiles.id and public.is_event_admin(ep.event_id)));

-- event_participants: own row, or all rows of events you administer.
grant select on public.event_participants to authenticated;
create policy participants_self_read on public.event_participants for select to authenticated
  using (user_id = auth.uid() or public.is_event_admin(event_id));

-- gift_numbers: participants see box numbers only (taken/mine status comes from get_gift_board()).
grant select on public.gift_numbers to authenticated;
create policy gift_numbers_read on public.gift_numbers for select to authenticated
  using (public.is_event_participant(event_id) or public.is_event_admin(event_id));

-- gift_selections: a participant sees only their own selection; admins see their event's.
grant select on public.gift_selections to authenticated;
create policy gift_selections_read on public.gift_selections for select to authenticated
  using (public.is_event_admin(event_id)
         or exists (select 1 from public.event_participants ep
                     where ep.id = giver_participant_id and ep.user_id = auth.uid()));

-- gift_assignments: intentionally NO policy and NO grant. Service role only.

-- audit_logs / address_access_logs: admins read; nobody writes from the browser.
grant select on public.audit_logs, public.address_access_logs to authenticated;
create policy audit_admin_read on public.audit_logs for select to authenticated
  using (event_id is not null and public.is_event_admin(event_id));
create policy access_log_admin_read on public.address_access_logs for select to authenticated
  using (public.is_event_admin(event_id));

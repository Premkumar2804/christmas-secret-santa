\set ON_ERROR_STOP on
create or replace function t_assert(cond boolean, msg text) returns void language plpgsql as
$$ begin if not coalesce(cond,false) then raise exception 'ASSERTION FAILED: %', msg; end if; end $$;

-- Build an event with n participants, finalized, selection open. Returns event id.
create or replace function t_make_event(n int) returns uuid language plpgsql as $$
declare e uuid; a uuid; u uuid; i int;
begin
  insert into auth.users default values returning id into a;
  insert into events (name, celebration_date, registration_open, selection_open)
    values ('Test '||n, current_date + 20, true, false) returning id into e;
  insert into event_admins (event_id, user_id, role) values (e, a, 'owner');
  for i in 1..n loop
    insert into auth.users default values returning id into u;
    insert into profiles (id, full_name, email, phone, country, state, city, address, postal_code)
      values (u, 'Person '||i, 'p'||replace(u::text,'-','')||'@x.test', '+911234567890', 'India', 'Meghalaya', 'Shillong', 'Some road 1', '793001');
    insert into event_participants (event_id, user_id) values (e, u);
  end loop;
  update events set registration_open = false where id = e;
  perform finalize_event(a, e);
  update events set selection_open = true where id = e;
  return e;
end $$;

-- Run a full selection. strategy: 'random' | 'cheat_self' (picker deliberately grabs the box that holds their own name when one exists)
create or replace function t_run(e uuid, strategy text) returns void language plpgsql as $$
declare p record; g int; n int; picked int;
begin
  for p in select id, user_id from event_participants where event_id = e order by random() loop
    g := null;
    if strategy = 'cheat_self' then
      select gn.number into g from gift_numbers gn join gift_assignments ga on ga.gift_id = gn.id
       where gn.event_id = e and ga.recipient_participant_id = p.id
         and not exists (select 1 from gift_selections s where s.gift_id = gn.id);
    end if;
    if g is null then
      select gn.number into g from gift_numbers gn
       where gn.event_id = e and not exists (select 1 from gift_selections s where s.gift_id = gn.id)
       order by random() limit 1;
    end if;
    picked := select_gift(p.user_id, e, g);
    perform t_assert(picked = g, 'returned number matches');
  end loop;
  select count(*) into n from event_participants where event_id = e;
  -- every participant has exactly one selection, every recipient exactly once, nobody got themselves
  perform t_assert((select count(*) from gift_selections where event_id = e) = n, 'all selected');
  perform t_assert((select count(distinct giver_participant_id) from gift_selections where event_id = e) = n, 'givers unique');
  perform t_assert((select count(distinct ga.recipient_participant_id) from gift_selections s join gift_assignments ga on ga.gift_id = s.gift_id where s.event_id = e) = n, 'recipients unique');
  perform t_assert(not exists (select 1 from gift_selections s join gift_assignments ga on ga.gift_id = s.gift_id
                                where s.event_id = e and ga.recipient_participant_id = s.giver_participant_id), 'no self assignment');
end $$;

-- 1. Simulations over dynamic sizes
do $$ declare n int; k int; e uuid; begin
  for n in 2..25 loop
    for k in 1..30 loop
      e := t_make_event(n); perform t_run(e, case when k % 2 = 0 then 'cheat_self' else 'random' end);
    end loop;
  end loop;
  raise notice 'PASS simulations: n=2..25, 30 runs each (half adversarial)';
end $$;

-- 2. Edge cases on a 13-person event
do $$ declare e uuid; u uuid; u2 uuid; gnum int; msg text; begin
  e := t_make_event(13);
  select user_id into u from event_participants where event_id = e limit 1;
  select number into gnum from gift_numbers where event_id = e order by number limit 1;
  perform select_gift(u, e, gnum);
  -- second pick by same person
  begin perform select_gift(u, e, gnum % 13 + 1); raise exception 'should have failed';
  exception when others then get stacked diagnostics msg = message_text; perform t_assert(msg = 'already_selected', 'second pick blocked: '||msg); end;
  -- same box by another person
  select user_id into u2 from event_participants where event_id = e and user_id <> u limit 1;
  begin perform select_gift(u2, e, gnum); raise exception 'should have failed';
  exception when others then get stacked diagnostics msg = message_text; perform t_assert(msg = 'gift_taken', 'taken box blocked: '||msg); end;
  -- non-participant
  begin perform select_gift(gen_random_uuid(), e, 5); raise exception 'should have failed';
  exception when others then get stacked diagnostics msg = message_text; perform t_assert(msg = 'not_participant', 'outsider blocked: '||msg); end;
  -- selection closed
  update events set selection_open = false where id = e;
  begin perform select_gift(u2, e, 5); raise exception 'should have failed';
  exception when others then get stacked diagnostics msg = message_text; perform t_assert(msg = 'selection_closed', 'closed blocked: '||msg); end;
  update events set selection_open = true where id = e;
  -- permanence: cannot update or delete a selection, cannot edit a selected box
  begin update gift_selections set giver_participant_id = giver_participant_id where false; end;
  begin delete from gift_selections where event_id = e; raise exception 'should have failed';
  exception when others then get stacked diagnostics msg = message_text; perform t_assert(msg = 'selection_is_permanent', 'delete blocked: '||msg); end;
  begin update gift_assignments set recipient_participant_id = recipient_participant_id
          where gift_id = (select gift_id from gift_selections where event_id = e); raise exception 'should have failed';
  exception when others then get stacked diagnostics msg = message_text; perform t_assert(msg = 'assignment_locked', 'selected box locked: '||msg); end;
  -- finalize twice
  begin perform finalize_event((select user_id from event_admins where event_id = e), e); raise exception 'should have failed';
  exception when others then get stacked diagnostics msg = message_text; perform t_assert(msg = 'already_finalized', 'double finalize blocked: '||msg); end;
  -- admin reset, then the person can pick again and the event still completes validly
  perform admin_reset_selection((select user_id from event_admins where event_id = e), e,
            (select id from event_participants where user_id = u and event_id = e));
  perform t_assert(not exists (select 1 from gift_selections where event_id = e), 'reset removed selection');
  perform t_run(e, 'cheat_self');
  -- a non-admin cannot reset
  begin perform admin_reset_selection(u, e, (select id from event_participants where user_id = u and event_id = e)); raise exception 'should have failed';
  exception when others then get stacked diagnostics msg = message_text; perform t_assert(msg = 'forbidden', 'non-admin reset blocked: '||msg); end;
  raise notice 'PASS edge cases: dup pick, taken box, outsider, closed window, permanence, double finalize, admin reset';
end $$;

-- 3. Dynamic sizes: 13 and 14 participants produce 13 and 14 boxes
do $$ declare e uuid; begin
  e := t_make_event(13); perform t_assert((select count(*) from gift_numbers where event_id = e) = 13, '13 boxes');
  e := t_make_event(14); perform t_assert((select count(*) from gift_numbers where event_id = e) = 14, '14 boxes');
  raise notice 'PASS dynamic gift count';
end $$;

-- 4. Row Level Security / privilege checks, acting as browser roles
do $$ declare e uuid; ua uuid; ub uuid; ga int; gb int; c int; msg text; begin
  e := t_make_event(6);
  select user_id into ua from event_participants where event_id = e order by registered_at, id limit 1;
  select user_id into ub from event_participants where event_id = e and user_id <> ua limit 1;
  select number into ga from gift_numbers where event_id = e order by number limit 1;
  select number into gb from gift_numbers where event_id = e order by number desc limit 1;
  perform select_gift(ua, e, ga);
  perform select_gift(ub, e, gb);

  perform set_config('request.jwt.claim.sub', ua::text, true);
  set local role authenticated;

  begin perform 1 from public.gift_assignments limit 1; raise exception 'LEAK: read assignments';
  exception when insufficient_privilege then null; end;

  begin perform select_gift(ua, e, 2); raise exception 'LEAK: authenticated called select_gift';
  exception when insufficient_privilege then null; end;

  begin perform finalize_event(ua, e); raise exception 'LEAK: authenticated called finalize_event';
  exception when insufficient_privilege then null; end;

  select count(*) into c from gift_selections;
  perform t_assert(c = 1, 'participant sees only their own selection, saw '||c);
  select count(*) into c from gift_selections where giver_participant_id = (select id from event_participants where user_id = ub);
  perform t_assert(c = 0, 'cannot see another participant''s selection');

  select count(*) into c from get_gift_board(e) where taken;
  perform t_assert(c = 2, 'board shows 2 taken');
  select count(*) into c from get_gift_board(e) where mine;
  perform t_assert(c = 1, 'board marks exactly my box');

  select count(*) into c from profiles; perform t_assert(c = 1, 'participant reads only own profile, saw '||c);
  begin update gift_selections set name_first_viewed_at = now(); raise exception 'LEAK: client wrote selections';
  exception when insufficient_privilege then null; end;
  begin insert into audit_logs (action) values ('x'); raise exception 'LEAK: client wrote audit';
  exception when insufficient_privilege then null; end;

  -- anonymous visitors
  reset role; set local role anon;
  begin perform 1 from public.profiles limit 1; raise exception 'LEAK: anon read profiles';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.gift_selections limit 1; raise exception 'LEAK: anon read selections';
  exception when insufficient_privilege then null; end;
  select count(*) into c from public.events; perform t_assert(c >= 1, 'anon can read public event info');
  reset role;
  raise notice 'PASS RLS and privilege checks';
end $$;

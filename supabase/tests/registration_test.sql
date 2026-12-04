\set ON_ERROR_STOP on
create or replace function r_expect(sql text, expected text) returns void language plpgsql as $$
declare msg text; begin
  begin execute sql; raise exception 'did not fail (expected %)', expected;
  exception when others then get stacked diagnostics msg = message_text;
    if msg <> expected then raise exception 'expected %, got %', expected, msg; end if; end;
end $$;

do $$ declare e uuid; admin uuid; u1 uuid; u2 uuid; u3 uuid; pid uuid; begin
  insert into auth.users default values returning id into admin;
  insert into auth.users default values returning id into u1;
  insert into auth.users default values returning id into u2;
  insert into auth.users default values returning id into u3;
  insert into events (name, celebration_date, registration_open) values ('Reg test', current_date + 5, false) returning id into e;
  insert into event_admins values (e, admin, 'owner');

  -- closed by flag
  perform r_expect(format($f$select register_participant(%L,%L,false,'a@x.test','Ann Lee','+911234567890','India','Meghalaya','Shillong','Road 1 A','793001',null)$f$, u1, e), 'registration_closed');
  update events set registration_open = true where id = e;
  -- closed by window (database clock)
  update events set registration_closes_at = now() - interval '1 minute', registration_opens_at = now() - interval '1 day' where id = e;
  perform r_expect(format($f$select register_participant(%L,%L,false,'a@x.test','Ann Lee','+911234567890','India','Meghalaya','Shillong','Road 1 A','793001',null)$f$, u1, e), 'registration_closed');
  update events set registration_closes_at = now() + interval '1 day' where id = e;

  pid := register_participant(u1, e, false, ' A@X.test ', 'Ann Lee', '+911234567890', 'India', 'Meghalaya', 'Shillong', 'Road 1 A', '793001', 'books');
  if pid is null then raise exception 'no participant id'; end if;
  if (select email from profiles where id = u1) <> 'a@x.test' then raise exception 'email not normalised'; end if;

  perform r_expect(format($f$select register_participant(%L,%L,false,'a@x.test','Ann Lee','+911234567890','India','Meghalaya','Shillong','Road 1 A','793001',null)$f$, u1, e), 'already_registered');
  -- same email, different account
  perform r_expect(format($f$select register_participant(%L,%L,false,'A@x.test','Bob Ray','+911234567890','India','Meghalaya','Shillong','Road 2 B','793001',null)$f$, u2, e), 'email_in_use');
  -- bad data hits table check constraints
  begin perform register_participant(u2, e, false, 'b@x.test', 'B', 'abc', 'India', 'Meghalaya', 'Shillong', 'Road 2 B', '793001', null);
    raise exception 'bad data accepted'; exception when check_violation then null; end;

  -- admin import works while registration is closed, never overwrites an existing profile
  update events set registration_open = false where id = e;
  pid := register_participant(u2, e, true, 'b@x.test', 'Bob Ray', '+911234567890', 'India', 'Meghalaya', 'Shillong', 'Road 2 B', '793001', null);
  perform register_participant(u3, e, true, 'c@x.test', 'Cy Wu', '+911234567890', 'India', 'Meghalaya', 'Shillong', 'Road 3 C', '793001', null);
  if (select count(*) from event_participants where event_id = e) <> 3 then raise exception 'expected 3 participants'; end if;

  -- after finalize nobody (not even admin import) can register
  perform finalize_event(admin, e);
  perform r_expect(format($f$select register_participant(gen_random_uuid(),%L,true,'d@x.test','Di Fo','+911234567890','India','Meghalaya','Shillong','Road 4 D','793001',null)$f$, e), 'registration_closed');

  -- participants cannot call it from the browser
  set local role authenticated;
  begin perform register_participant(u1, e, false, 'z@x.test','Zed Zed','+911234567890','India','Meghalaya','Shillong','Road 9 Z','793001',null);
    raise exception 'LEAK: browser called register_participant'; exception when insufficient_privilege then null; end;
  reset role;
  raise notice 'PASS registration rules';
end $$;

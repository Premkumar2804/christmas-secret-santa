-- Christmas Secret Santa: schema
-- All timestamps are timestamptz (stored as UTC). Display conversion happens in the app
-- using events.timezone (default Asia/Kolkata).

create extension if not exists pgcrypto;

create or replace function public.is_valid_timezone(tz text)
returns boolean language plpgsql stable as $$
begin
  perform now() at time zone tz;
  return true;
exception when others then
  return false;
end $$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- events
create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 120),
  description text check (description is null or char_length(description) <= 2000),
  celebration_date date not null,
  timezone text not null default 'Asia/Kolkata' check (public.is_valid_timezone(timezone)),
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  selection_opens_at timestamptz,
  selection_closes_at timestamptz,
  profile_lock_at timestamptz,
  registration_open boolean not null default false,
  selection_open boolean not null default false,
  finalized_at timestamptz,          -- set by finalize_event(): participant list frozen, gifts generated
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (registration_closes_at is null or registration_opens_at is null
         or registration_closes_at > registration_opens_at),
  check (selection_closes_at is null or selection_opens_at is null
         or selection_closes_at > selection_opens_at)
);
create trigger events_touch before update on public.events
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- event_settings (reveal schedule)
-- Mode: auto   -> visible when now() >= *_at
--       manual -> visible only after the admin sets *_released_at
--       disabled -> never visible
-- *_revoked removes future access regardless of mode.
create table public.event_settings (
  event_id uuid primary key references public.events (id) on delete cascade,
  name_reveal_mode text not null default 'auto' check (name_reveal_mode in ('auto','manual','disabled')),
  name_reveal_at timestamptz,
  name_released_at timestamptz,
  name_revoked boolean not null default false,
  address_reveal_mode text not null default 'auto' check (address_reveal_mode in ('auto','manual','disabled')),
  address_reveal_at timestamptz,
  address_released_at timestamptz,
  address_revoked boolean not null default false,
  phone_reveal_mode text not null default 'auto' check (phone_reveal_mode in ('auto','manual','disabled')),
  phone_reveal_at timestamptz,
  phone_released_at timestamptz,
  phone_revoked boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger event_settings_touch before update on public.event_settings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- event_admins
create table public.event_admins (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'admin' check (role in ('owner','admin')),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_admins_user_idx on public.event_admins (user_id);

-- ---------------------------------------------------------------- profiles (personal details)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (email = lower(email) and char_length(email) <= 254),
  phone text not null check (phone ~ '^[0-9+()\- ]{7,20}$'),
  country text not null check (char_length(country) between 2 and 80),
  state text not null check (char_length(state) between 2 and 80),
  city text not null check (char_length(city) between 2 and 80),
  address text not null check (char_length(address) between 5 and 500),
  postal_code text not null check (char_length(postal_code) between 3 and 12),
  gift_preferences text check (gift_preferences is null or char_length(gift_preferences) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (email);   -- duplicate-registration guard
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- event_participants
create table public.event_participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'registered' check (status in ('registered','withdrawn')),
  registered_at timestamptz not null default now(),
  unique (event_id, user_id),
  unique (id, event_id)             -- target for composite FKs: keeps related rows in the same event
);
create index event_participants_user_idx on public.event_participants (user_id);

-- ---------------------------------------------------------------- gift_numbers (the visible boxes)
-- The number of boxes is dynamic: finalize_event() creates one per registered participant.
create table public.gift_numbers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  number integer not null check (number > 0),
  unique (event_id, number),
  unique (id, event_id)
);

-- ---------------------------------------------------------------- gift_assignments (SECRET: box -> recipient)
-- Never readable by participants. Contents of UNSELECTED boxes may be silently swapped
-- by select_gift() (lazy-swap matching). Contents of SELECTED boxes are immutable.
create table public.gift_assignments (
  gift_id uuid primary key,
  event_id uuid not null,
  recipient_participant_id uuid not null,
  foreign key (gift_id, event_id) references public.gift_numbers (id, event_id) on delete cascade,
  foreign key (recipient_participant_id, event_id) references public.event_participants (id, event_id) on delete cascade,
  -- one giver per recipient: a recipient sits in exactly one box.
  -- Deferrable so two boxes can swap contents inside one statement/transaction.
  constraint gift_assignments_one_box_per_recipient
    unique (event_id, recipient_participant_id) deferrable initially deferred
);

-- ---------------------------------------------------------------- gift_selections
create table public.gift_selections (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  gift_id uuid not null unique,                    -- one participant per gift number
  giver_participant_id uuid not null,
  selected_at timestamptz not null default now(),
  name_first_viewed_at timestamptz,                -- "reveal-viewed" timestamp
  foreign key (gift_id, event_id) references public.gift_numbers (id, event_id) on delete cascade,
  foreign key (giver_participant_id, event_id) references public.event_participants (id, event_id) on delete cascade,
  constraint gift_selections_one_per_participant unique (event_id, giver_participant_id)
);

-- ---------------------------------------------------------------- audit + access logs
create table public.audit_logs (
  id bigint generated always as identity primary key,
  event_id uuid references public.events (id) on delete set null,
  actor_id uuid,
  action text not null,
  entity text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_event_idx on public.audit_logs (event_id, created_at desc);

create table public.address_access_logs (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events (id) on delete cascade,
  viewer_user_id uuid not null,
  field text not null check (field in ('name','address','phone')),
  accessed_at timestamptz not null default now()
);
create index address_access_logs_event_idx on public.address_access_logs (event_id, accessed_at desc);

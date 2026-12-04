-- Group chat (alias-only for participants, traceable by admin) + profile photo
alter table public.profiles
  add column if not exists avatar_url text,
  add column if not exists chat_alias text check (chat_alias is null or char_length(chat_alias) between 2 and 40);

create table if not exists public.event_chat_messages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  sender_user_id uuid not null references auth.users (id) on delete cascade,
  alias_name text not null check (char_length(alias_name) between 2 and 40),
  avatar_url text,
  message text not null check (char_length(message) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists event_chat_messages_event_idx
  on public.event_chat_messages (event_id, created_at asc);

alter table public.event_chat_messages enable row level security;

grant select on public.event_chat_messages to authenticated;
create policy chat_read_participants on public.event_chat_messages
  for select to authenticated
  using (public.is_event_participant(event_id) or public.is_event_admin(event_id));

-- Enable WebSocket Realtime on event_chat_messages
do $$
begin
  alter publication supabase_realtime add table public.event_chat_messages;
exception when duplicate_object then
  null;
end $$;

-- Reveal who your Secret Santa (the giver who sent your gift & task) is
alter table public.event_settings
  add column if not exists santa_reveal_mode text not null default 'manual'
    check (santa_reveal_mode in ('auto', 'manual', 'disabled')),
  add column if not exists santa_reveal_at timestamptz,
  add column if not exists santa_released_at timestamptz,
  add column if not exists santa_revoked boolean not null default false;

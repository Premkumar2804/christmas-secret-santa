-- Secret Santa tasks: giver -> recipient (anonymous to recipient) + task reveal settings
alter table public.gift_selections
  add column if not exists task_description text
    check (task_description is null or char_length(task_description) <= 1000),
  add column if not exists task_url text
    check (task_url is null or char_length(task_url) <= 500),
  add column if not exists task_sent_at timestamptz,
  add column if not exists task_completed_at timestamptz;

alter table public.event_settings
  add column if not exists task_reveal_mode text not null default 'auto'
    check (task_reveal_mode in ('auto', 'manual', 'disabled')),
  add column if not exists task_reveal_at timestamptz,
  add column if not exists task_released_at timestamptz,
  add column if not exists task_revoked boolean not null default false;

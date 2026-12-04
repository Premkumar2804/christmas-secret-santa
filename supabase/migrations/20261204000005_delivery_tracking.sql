-- Delivery status tracking and organizer reminders
alter table public.gift_selections
  add column if not exists delivery_status text not null default 'pending'
    check (delivery_status in ('pending', 'shipped', 'delivered')),
  add column if not exists delivery_note text
    check (delivery_note is null or char_length(delivery_note) <= 300),
  add column if not exists delivery_updated_at timestamptz;

alter table public.events
  add column if not exists delivery_reminder_message text
    check (delivery_reminder_message is null or char_length(delivery_reminder_message) <= 500),
  add column if not exists delivery_reminder_sent_at timestamptz;

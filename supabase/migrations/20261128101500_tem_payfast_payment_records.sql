alter table public.orders add column if not exists payment_status text not null default 'not_required' check (payment_status in ('not_required','pending','paid','failed','cancelled'));
create table if not exists public.order_payments (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null unique references public.orders(id) on delete cascade,
 provider text not null default 'payfast' check (provider='payfast'),
 status text not null default 'pending' check (status in ('pending','paid','failed','cancelled')),
 merchant_payment_id text not null unique,
 provider_payment_id text,
 amount numeric(10,2) not null check (amount>0),
 currency char(3) not null default 'ZAR',
 provider_payload jsonb,
 verified_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists order_payments_status_created_idx on public.order_payments(status,created_at desc);
alter table public.order_payments enable row level security;
revoke all on public.order_payments from anon,authenticated;
grant all on public.order_payments to service_role;

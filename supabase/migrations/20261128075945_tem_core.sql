-- TEM initial business schema. Additive foundation; discovery found no application tables.
create schema if not exists private;

do $$ begin
  create type public.tem_order_status as enum ('submitted','received','confirmed','preparing','ready','completed','cancelled');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.tem_fulfilment_method as enum ('collection','delivery');
exception when duplicate_object then null; end $$;

create table public.business_settings (
  id smallint primary key default 1 check (id = 1),
  business_name text not null default 'TEM Pub & Grill',
  tagline text not null default 'More than a Tavern.',
  phone text, whatsapp_number text, email text, address text,
  opening_hours jsonb not null default '{}'::jsonb,
  currency char(3) not null default 'ZAR',
  orders_enabled boolean not null default false,
  collection_enabled boolean not null default false,
  delivery_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.business_settings(id) values(1);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique, name text not null, description text,
  sort_order integer not null default 0, is_published boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
insert into public.categories(slug,name,description,sort_order) values
('bakery','The Bakery','Freshly baked goods and bakery favourites.',1),
('kitchen','The Kitchen','Fast food and prepared favourites.',2),
('braai','The Braai','Food prepared over the fire.',3),
('tavern','The Tavern','The venue, gatherings and experiences.',4);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  slug text not null unique, name text not null, description text,
  price numeric(10,2) not null check(price >= 0), currency char(3) not null default 'ZAR',
  image_url text, is_available boolean not null default true,
  is_published boolean not null default false, is_demo boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index products_public_listing_idx on public.products(category_id,sort_order) where is_published and is_available;

create table public.staff_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check(role in ('owner','manager','staff')),
  display_name text, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(), order_number text not null unique,
  customer_name text not null, customer_phone text not null, customer_email text,
  fulfilment_method public.tem_fulfilment_method not null, delivery_address text, customer_note text,
  status public.tem_order_status not null default 'submitted',
  subtotal numeric(10,2) not null check(subtotal >= 0), total numeric(10,2) not null check(total >= 0),
  currency char(3) not null default 'ZAR',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index orders_status_created_idx on public.orders(status,created_at desc);
create index orders_created_idx on public.orders(created_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null, unit_price numeric(10,2) not null check(unit_price >= 0),
  quantity integer not null check(quantity between 1 and 30),
  line_total numeric(10,2) not null check(line_total >= 0), created_at timestamptz not null default now()
);
create index order_items_order_idx on public.order_items(order_id);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
  from_status public.tem_order_status, to_status public.tem_order_status not null,
  changed_by uuid references auth.users(id) on delete set null, note text, created_at timestamptz not null default now()
);
create index order_history_order_idx on public.order_status_history(order_id,created_at desc);

create table public.events (
  id uuid primary key default gen_random_uuid(), title text not null, slug text not null unique,
  description text, image_url text, starts_at timestamptz, ends_at timestamptz,
  is_published boolean not null default false, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.event_enquiries (
  id uuid primary key default gen_random_uuid(), event_id uuid references public.events(id) on delete set null,
  customer_name text not null, customer_phone text not null, message text, created_at timestamptz not null default now()
);
create table public.promotions (
  id uuid primary key default gen_random_uuid(), title text not null, description text, image_url text,
  starts_at timestamptz, ends_at timestamptz, is_published boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.gallery_items (
  id uuid primary key default gen_random_uuid(), title text, image_url text not null,
  category text not null default 'general', alt_text text, sort_order integer not null default 0,
  is_published boolean not null default false, created_at timestamptz not null default now()
);

create function private.is_tem_staff(required_roles text[] default null)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(
    select 1 from public.staff_members s
    where s.user_id = (select auth.uid()) and s.is_active
      and (required_roles is null or s.role = any(required_roles))
  );
$$;
revoke all on function private.is_tem_staff(text[]) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.is_tem_staff(text[]) to authenticated;

alter table public.business_settings enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.staff_members enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.events enable row level security;
alter table public.event_enquiries enable row level security;
alter table public.promotions enable row level security;
alter table public.gallery_items enable row level security;

create policy "Public read business settings" on public.business_settings for select to anon,authenticated using(true);
create policy "TEM managers manage settings" on public.business_settings for all to authenticated using(private.is_tem_staff(array['owner','manager'])) with check(private.is_tem_staff(array['owner','manager']));
create policy "Public read published categories" on public.categories for select to anon,authenticated using(is_published);
create policy "TEM staff manage categories" on public.categories for all to authenticated using(private.is_tem_staff(array['owner','manager','staff'])) with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "Public read available published products" on public.products for select to anon,authenticated using(is_published and is_available);
create policy "TEM staff manage products" on public.products for all to authenticated using(private.is_tem_staff(array['owner','manager','staff'])) with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "Staff read own membership" on public.staff_members for select to authenticated using(user_id=(select auth.uid()) or private.is_tem_staff(array['owner']));
create policy "Owners manage staff" on public.staff_members for all to authenticated using(private.is_tem_staff(array['owner'])) with check(private.is_tem_staff(array['owner']));
create policy "TEM staff read orders" on public.orders for select to authenticated using(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff update orders" on public.orders for update to authenticated using(private.is_tem_staff(array['owner','manager','staff'])) with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff read order items" on public.order_items for select to authenticated using(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff read order history" on public.order_status_history for select to authenticated using(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff add order history" on public.order_status_history for insert to authenticated with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "Public read published events" on public.events for select to anon,authenticated using(is_published);
create policy "TEM staff manage events" on public.events for all to authenticated using(private.is_tem_staff(array['owner','manager','staff'])) with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff read event enquiries" on public.event_enquiries for select to authenticated using(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff update event enquiries" on public.event_enquiries for update to authenticated using(private.is_tem_staff(array['owner','manager','staff'])) with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "Public read published promotions" on public.promotions for select to anon,authenticated using(is_published);
create policy "TEM staff manage promotions" on public.promotions for all to authenticated using(private.is_tem_staff(array['owner','manager','staff'])) with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "Public read published gallery" on public.gallery_items for select to anon,authenticated using(is_published);
create policy "TEM staff manage gallery" on public.gallery_items for all to authenticated using(private.is_tem_staff(array['owner','manager','staff'])) with check(private.is_tem_staff(array['owner','manager','staff']));

-- This is the only guest order-creation path. It reads prices from the database.
-- Orders stay disabled until the owner confirms the operational model.
create function public.create_tem_order(
  p_customer_name text,p_customer_phone text,p_items jsonb,p_fulfilment_method text,
  p_customer_email text default null,p_delivery_address text default null,p_customer_note text default null
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_settings public.business_settings%rowtype; v_item jsonb; v_product public.products%rowtype;
  v_order_id uuid; v_order_number text; v_subtotal numeric(10,2):=0; v_quantity integer;
begin
  if length(trim(coalesce(p_customer_name,'')))<2 or length(trim(coalesce(p_customer_name,'')))>120 then raise exception 'Please provide a valid customer name'; end if;
  if length(regexp_replace(coalesce(p_customer_phone,''),'[^0-9+]','','g'))<7 or length(p_customer_phone)>30 then raise exception 'Please provide a valid phone number'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>20 then raise exception 'The basket is empty or contains too many items'; end if;
  select * into v_settings from public.business_settings where id=1;
  if not found or not v_settings.orders_enabled then raise exception 'Online ordering is not enabled yet'; end if;
  if p_fulfilment_method not in ('collection','delivery') then raise exception 'Invalid fulfilment method'; end if;
  if p_fulfilment_method='collection' and not v_settings.collection_enabled then raise exception 'Collection is not currently enabled'; end if;
  if p_fulfilment_method='delivery' and (not v_settings.delivery_enabled or length(trim(coalesce(p_delivery_address,'')))<8) then raise exception 'Delivery is not currently available'; end if;
  v_order_id:=gen_random_uuid();
  v_order_number:='TEM-'||to_char(now() at time zone 'Africa/Johannesburg','YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
  for v_item in select value from jsonb_array_elements(p_items) loop
    if coalesce(v_item->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'An item in the basket is invalid'; end if;
    if coalesce(v_item->>'quantity','') !~ '^[0-9]{1,2}$' then raise exception 'An item quantity is invalid'; end if;
    v_quantity:=(v_item->>'quantity')::integer;
    if v_quantity<1 or v_quantity>30 then raise exception 'An item quantity is outside the allowed range'; end if;
    select * into v_product from public.products where id=(v_item->>'product_id')::uuid and is_published and is_available and not is_demo for share;
    if not found then raise exception 'One or more items are no longer available'; end if;
    v_subtotal:=v_subtotal+(v_product.price*v_quantity);
    insert into public.order_items(order_id,product_id,name,unit_price,quantity,line_total) values(v_order_id,v_product.id,v_product.name,v_product.price,v_quantity,v_product.price*v_quantity);
  end loop;
  insert into public.orders(id,order_number,customer_name,customer_phone,customer_email,fulfilment_method,delivery_address,customer_note,status,subtotal,total,currency)
  values(v_order_id,v_order_number,trim(p_customer_name),trim(p_customer_phone),nullif(trim(coalesce(p_customer_email,'')),''),p_fulfilment_method::public.tem_fulfilment_method,nullif(trim(coalesce(p_delivery_address,'')),''),nullif(trim(coalesce(p_customer_note,'')),''),'submitted',v_subtotal,v_subtotal,v_settings.currency);
  insert into public.order_status_history(order_id,to_status,note) values(v_order_id,'submitted','Order submitted by customer');
  return jsonb_build_object('order_id',v_order_id,'order_number',v_order_number,'status','submitted','total',v_subtotal,'currency',v_settings.currency);
end;
$$;
revoke all on function public.create_tem_order(text,text,jsonb,text,text,text,text) from public;
grant execute on function public.create_tem_order(text,text,jsonb,text,text,text,text) to anon,authenticated;

grant select on public.business_settings,public.categories,public.products,public.events,public.promotions,public.gallery_items to anon,authenticated;
grant select,update on public.orders to authenticated;
grant select on public.order_items,public.order_status_history to authenticated;
grant select,insert,update,delete on public.products,public.categories,public.events,public.promotions,public.gallery_items,public.staff_members,public.business_settings to authenticated;
grant insert,update on public.order_status_history to authenticated;
-- No public direct INSERT permission exists for orders or order_items.

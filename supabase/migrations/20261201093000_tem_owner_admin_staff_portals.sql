create table if not exists public.site_content (
  content_key text primary key check (content_key ~ '^[a-z0-9][a-z0-9._-]{1,119}$'),
  section text not null, label text not null, content text not null default '',
  media_url text, media_alt text, is_published boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.site_content enable row level security;
create policy "Public read published site content" on public.site_content for select to anon,authenticated using(is_published);
create policy "TEM admin read site content" on public.site_content for select to authenticated using(private.is_tem_staff(array['owner','manager']));
create policy "TEM admin insert site content" on public.site_content for insert to authenticated with check(private.is_tem_staff(array['owner','manager']));
create policy "TEM admin update site content" on public.site_content for update to authenticated using(private.is_tem_staff(array['owner','manager'])) with check(private.is_tem_staff(array['owner','manager']));
create policy "TEM admin delete site content" on public.site_content for delete to authenticated using(private.is_tem_staff(array['owner','manager']));
drop policy if exists "TEM staff insert categories" on public.categories;
drop policy if exists "TEM staff update categories" on public.categories;
drop policy if exists "TEM staff delete categories" on public.categories;
create policy "TEM managers insert categories" on public.categories for insert to authenticated with check(private.is_tem_staff(array['owner','manager']));
create policy "TEM managers update categories" on public.categories for update to authenticated using(private.is_tem_staff(array['owner','manager'])) with check(private.is_tem_staff(array['owner','manager']));
create policy "TEM managers delete categories" on public.categories for delete to authenticated using(private.is_tem_staff(array['owner','manager']));
drop policy if exists "Read categories" on public.categories;
create policy "Read categories" on public.categories for select to anon,authenticated using(is_published or private.is_tem_staff(array['owner','manager']));
drop policy if exists "TEM staff insert products" on public.products;
drop policy if exists "TEM staff update products" on public.products;
drop policy if exists "TEM staff delete products" on public.products;
create policy "TEM managers insert products" on public.products for insert to authenticated with check(private.is_tem_staff(array['owner','manager']));
create policy "TEM managers update products" on public.products for update to authenticated using(private.is_tem_staff(array['owner','manager'])) with check(private.is_tem_staff(array['owner','manager']));
create policy "TEM managers delete products" on public.products for delete to authenticated using(private.is_tem_staff(array['owner','manager']));
drop policy if exists "Read products" on public.products;
create policy "Read products" on public.products for select to anon,authenticated using((is_published and is_available) or private.is_tem_staff(array['owner','manager']));
drop policy if exists "TEM staff insert events" on public.events;
drop policy if exists "TEM staff update events" on public.events;
drop policy if exists "TEM staff delete events" on public.events;
create policy "TEM managers insert events" on public.events for insert to authenticated with check(private.is_tem_staff(array['owner','manager']));
create policy "TEM managers update events" on public.events for update to authenticated using(private.is_tem_staff(array['owner','manager'])) with check(private.is_tem_staff(array['owner','manager']));
create policy "TEM managers delete events" on public.events for delete to authenticated using(private.is_tem_staff(array['owner','manager']));
drop policy if exists "Read events" on public.events;
create policy "Read events" on public.events for select to anon,authenticated using(is_published or private.is_tem_staff(array['owner','manager']));
drop policy if exists "TEM staff insert promotions" on public.promotions;
drop policy if exists "TEM staff update promotions" on public.promotions;
drop policy if exists "TEM staff delete promotions" on public.promotions;
create policy "TEM managers insert promotions" on public.promotions for insert to authenticated with check(private.is_tem_staff(array['owner','manager']));
create policy "TEM managers update promotions" on public.promotions for update to authenticated using(private.is_tem_staff(array['owner','manager'])) with check(private.is_tem_staff(array['owner','manager']));
create policy "TEM managers delete promotions" on public.promotions for delete to authenticated using(private.is_tem_staff(array['owner','manager']));
drop policy if exists "Read promotions" on public.promotions;
create policy "Read promotions" on public.promotions for select to anon,authenticated using(is_published or private.is_tem_staff(array['owner','manager']));
drop policy if exists "TEM staff insert gallery" on public.gallery_items;
drop policy if exists "TEM staff update gallery" on public.gallery_items;
drop policy if exists "TEM staff delete gallery" on public.gallery_items;
create policy "TEM managers insert gallery" on public.gallery_items for insert to authenticated with check(private.is_tem_staff(array['owner','manager']));
create policy "TEM managers update gallery" on public.gallery_items for update to authenticated using(private.is_tem_staff(array['owner','manager'])) with check(private.is_tem_staff(array['owner','manager']));
create policy "TEM managers delete gallery" on public.gallery_items for delete to authenticated using(private.is_tem_staff(array['owner','manager']));
drop policy if exists "Read gallery" on public.gallery_items;
create policy "Read gallery" on public.gallery_items for select to anon,authenticated using(is_published or private.is_tem_staff(array['owner','manager']));
drop policy if exists "TEM managers update settings" on public.business_settings;
create policy "TEM owner updates settings" on public.business_settings for update to authenticated using(private.is_tem_staff(array['owner'])) with check(private.is_tem_staff(array['owner']));
create table if not exists public.order_notification_log (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 status public.tem_order_status not null, channel text not null check(channel in ('email','whatsapp','sms')),
 recipient text not null, delivery_status text not null check(delivery_status in ('sent','failed','not_configured')),
 provider_reference text, error_message text, created_at timestamptz not null default now()
);
create index if not exists order_notification_log_order_idx on public.order_notification_log(order_id,created_at desc);
alter table public.order_notification_log enable row level security;
create policy "TEM managers read notification log" on public.order_notification_log for select to authenticated using(private.is_tem_staff(array['owner','manager']));
revoke all on public.order_notification_log from anon,authenticated;
grant select on public.order_notification_log to authenticated;
grant all on public.order_notification_log to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('tem-site-media','tem-site-media',true,20971520,array['image/jpeg','image/png','image/webp','image/avif','image/gif','video/mp4','video/webm'])
on conflict(id) do update set public=true,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;
create policy "TEM public read site media" on storage.objects for select to anon,authenticated using(bucket_id='tem-site-media');
create policy "TEM admins upload site media" on storage.objects for insert to authenticated with check(bucket_id='tem-site-media' and private.is_tem_staff(array['owner','manager']));
create policy "TEM admins update site media" on storage.objects for update to authenticated using(bucket_id='tem-site-media' and private.is_tem_staff(array['owner','manager'])) with check(bucket_id='tem-site-media' and private.is_tem_staff(array['owner','manager']));
create policy "TEM admins delete site media" on storage.objects for delete to authenticated using(bucket_id='tem-site-media' and private.is_tem_staff(array['owner','manager']));

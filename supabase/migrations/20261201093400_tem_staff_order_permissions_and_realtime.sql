drop policy if exists "TEM staff update orders" on public.orders;
create policy "TEM managers update orders" on public.orders for update to authenticated
using(private.is_tem_staff(array['owner','manager']))
with check(private.is_tem_staff(array['owner','manager']));
drop policy if exists "Authenticated read products" on public.products;
drop policy if exists "Public read published products" on public.products;
drop policy if exists "Authenticated read categories" on public.categories;
drop policy if exists "Public read published categories" on public.categories;
drop policy if exists "Authenticated read events" on public.events;
drop policy if exists "Public read published events" on public.events;
drop policy if exists "Authenticated read promotions" on public.promotions;
drop policy if exists "Public read published promotions" on public.promotions;
drop policy if exists "Authenticated read gallery" on public.gallery_items;
drop policy if exists "Public read published gallery" on public.gallery_items;
alter publication supabase_realtime add table public.orders;

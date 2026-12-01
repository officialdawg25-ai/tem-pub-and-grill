-- Enforce MFA at the database boundary, not only in the portal UI.
create or replace function private.is_tem_staff(required_roles text[] default null)
returns boolean language sql stable security definer set search_path = ''
as $$
 select coalesce((select auth.jwt()->>'aal')='aal2',false)
 and exists(select 1 from public.staff_members s where s.user_id=(select auth.uid()) and s.is_active and (required_roles is null or s.role=any(required_roles)));
$$;
-- Remove legacy FOR ALL policies which accidentally allowed staff to edit the catalogue and website.
drop policy if exists "TEM staff manage categories" on public.categories;
drop policy if exists "TEM staff manage products" on public.products;
drop policy if exists "TEM staff manage events" on public.events;
drop policy if exists "TEM staff manage promotions" on public.promotions;
drop policy if exists "TEM staff manage gallery" on public.gallery_items;
drop policy if exists "TEM managers manage settings" on public.business_settings;
-- Order status changes must pass through the server-side transition validator.
drop policy if exists "TEM staff update orders" on public.orders;
drop policy if exists "TEM managers update orders" on public.orders;
-- Keep public reads public, and privileged reads behind the MFA-aware staff helper.
drop policy if exists "Read categories" on public.categories;
create policy "Public read published categories" on public.categories for select to anon,authenticated using(is_published);
create policy "TEM managers read all categories" on public.categories for select to authenticated using(private.is_tem_staff(array['owner','manager']));
drop policy if exists "Read products" on public.products;
create policy "Public read published products" on public.products for select to anon,authenticated using(is_published and is_available);
create policy "TEM managers read all products" on public.products for select to authenticated using(private.is_tem_staff(array['owner','manager']));
drop policy if exists "Read events" on public.events;
create policy "Public read published events" on public.events for select to anon,authenticated using(is_published);
create policy "TEM managers read all events" on public.events for select to authenticated using(private.is_tem_staff(array['owner','manager']));
drop policy if exists "Read promotions" on public.promotions;
create policy "Public read published promotions" on public.promotions for select to anon,authenticated using(is_published);
create policy "TEM managers read all promotions" on public.promotions for select to authenticated using(private.is_tem_staff(array['owner','manager']));
drop policy if exists "Read gallery" on public.gallery_items;
create policy "Public read published gallery" on public.gallery_items for select to anon,authenticated using(is_published);
create policy "TEM managers read all gallery" on public.gallery_items for select to authenticated using(private.is_tem_staff(array['owner','manager']));
-- Order readers are still allowed to subscribe to INSERT/UPDATE events in Realtime;
-- no browser role can directly mutate an order row.

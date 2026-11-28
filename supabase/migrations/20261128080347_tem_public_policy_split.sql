-- Split anonymous and authenticated public-content policies.
-- Anonymous queries must never need the private staff helper schema.
drop policy if exists "Read categories" on public.categories;
create policy "Public read published categories" on public.categories for select to anon using(is_published);
create policy "Authenticated read categories" on public.categories for select to authenticated using(is_published or private.is_tem_staff(array['owner','manager','staff']));

drop policy if exists "Read products" on public.products;
create policy "Public read published products" on public.products for select to anon using(is_published and is_available);
create policy "Authenticated read products" on public.products for select to authenticated using((is_published and is_available) or private.is_tem_staff(array['owner','manager','staff']));

drop policy if exists "Read events" on public.events;
create policy "Public read published events" on public.events for select to anon using(is_published);
create policy "Authenticated read events" on public.events for select to authenticated using(is_published or private.is_tem_staff(array['owner','manager','staff']));

drop policy if exists "Read promotions" on public.promotions;
create policy "Public read published promotions" on public.promotions for select to anon using(is_published);
create policy "Authenticated read promotions" on public.promotions for select to authenticated using(is_published or private.is_tem_staff(array['owner','manager','staff']));

drop policy if exists "Read gallery" on public.gallery_items;
create policy "Public read published gallery" on public.gallery_items for select to anon using(is_published);
create policy "Authenticated read gallery" on public.gallery_items for select to authenticated using(is_published or private.is_tem_staff(array['owner','manager','staff']));

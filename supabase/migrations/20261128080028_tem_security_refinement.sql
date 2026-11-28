-- TEM security and query-plan refinement after first live policy audit.
alter function public.create_tem_order(text,text,jsonb,text,text,text,text) security invoker;
revoke all on function public.create_tem_order(text,text,jsonb,text,text,text,text) from public, anon, authenticated;
grant execute on function public.create_tem_order(text,text,jsonb,text,text,text,text) to service_role;
revoke all on function public.rls_auto_enable() from public, anon, authenticated;

drop policy if exists "Public read business settings" on public.business_settings;
drop policy if exists "TEM managers manage settings" on public.business_settings;
create policy "Read business settings" on public.business_settings for select to anon,authenticated using(true);
create policy "TEM managers update settings" on public.business_settings for update to authenticated using(private.is_tem_staff(array['owner','manager'])) with check(private.is_tem_staff(array['owner','manager']));

drop policy if exists "Public read published categories" on public.categories;
drop policy if exists "TEM staff manage categories" on public.categories;
create policy "Read categories" on public.categories for select to anon,authenticated using(is_published or private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff insert categories" on public.categories for insert to authenticated with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff update categories" on public.categories for update to authenticated using(private.is_tem_staff(array['owner','manager','staff'])) with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff delete categories" on public.categories for delete to authenticated using(private.is_tem_staff(array['owner','manager','staff']));

drop policy if exists "Public read available published products" on public.products;
drop policy if exists "TEM staff manage products" on public.products;
create policy "Read products" on public.products for select to anon,authenticated using((is_published and is_available) or private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff insert products" on public.products for insert to authenticated with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff update products" on public.products for update to authenticated using(private.is_tem_staff(array['owner','manager','staff'])) with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff delete products" on public.products for delete to authenticated using(private.is_tem_staff(array['owner','manager','staff']));

drop policy if exists "Owners manage staff" on public.staff_members;
create policy "Owners insert staff" on public.staff_members for insert to authenticated with check(private.is_tem_staff(array['owner']));
create policy "Owners update staff" on public.staff_members for update to authenticated using(private.is_tem_staff(array['owner'])) with check(private.is_tem_staff(array['owner']));
create policy "Owners delete staff" on public.staff_members for delete to authenticated using(private.is_tem_staff(array['owner']));

drop policy if exists "Public read published events" on public.events;
drop policy if exists "TEM staff manage events" on public.events;
create policy "Read events" on public.events for select to anon,authenticated using(is_published or private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff insert events" on public.events for insert to authenticated with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff update events" on public.events for update to authenticated using(private.is_tem_staff(array['owner','manager','staff'])) with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff delete events" on public.events for delete to authenticated using(private.is_tem_staff(array['owner','manager','staff']));

drop policy if exists "Public read published promotions" on public.promotions;
drop policy if exists "TEM staff manage promotions" on public.promotions;
create policy "Read promotions" on public.promotions for select to anon,authenticated using(is_published or private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff insert promotions" on public.promotions for insert to authenticated with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff update promotions" on public.promotions for update to authenticated using(private.is_tem_staff(array['owner','manager','staff'])) with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff delete promotions" on public.promotions for delete to authenticated using(private.is_tem_staff(array['owner','manager','staff']));

drop policy if exists "Public read published gallery" on public.gallery_items;
drop policy if exists "TEM staff manage gallery" on public.gallery_items;
create policy "Read gallery" on public.gallery_items for select to anon,authenticated using(is_published or private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff insert gallery" on public.gallery_items for insert to authenticated with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff update gallery" on public.gallery_items for update to authenticated using(private.is_tem_staff(array['owner','manager','staff'])) with check(private.is_tem_staff(array['owner','manager','staff']));
create policy "TEM staff delete gallery" on public.gallery_items for delete to authenticated using(private.is_tem_staff(array['owner','manager','staff']));

drop policy if exists "TEM staff add order history" on public.order_status_history;
revoke insert,update,delete on public.order_status_history from anon,authenticated;

create index if not exists order_items_product_idx on public.order_items(product_id);
create index if not exists event_enquiries_event_idx on public.event_enquiries(event_id);
create index if not exists order_status_history_changed_by_idx on public.order_status_history(changed_by);

revoke insert,delete on public.business_settings from authenticated;
grant update on public.business_settings to authenticated;
grant insert,update,delete on public.categories,public.products,public.events,public.promotions,public.gallery_items,public.staff_members to authenticated;

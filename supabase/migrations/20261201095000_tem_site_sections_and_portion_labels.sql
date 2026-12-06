alter table public.products add column if not exists portion_label text;
create table if not exists public.site_sections(
 section_key text primary key check(section_key ~ '^[a-z0-9][a-z0-9._-]{1,119}$'),
 label text not null, is_enabled boolean not null default true, sort_order integer not null default 0,
 updated_by uuid references auth.users(id) on delete set null, updated_at timestamptz not null default now()
);
alter table public.site_sections enable row level security;
create policy "Public read enabled site sections" on public.site_sections for select to anon,authenticated using(is_enabled);
create policy "TEM admins read site sections" on public.site_sections for select to authenticated using(private.is_tem_staff(array['owner','manager']));
create policy "TEM owner manage site sections" on public.site_sections for all to authenticated using(private.is_tem_staff(array['owner'])) with check(private.is_tem_staff(array['owner']));
insert into public.site_sections(section_key,label,is_enabled,sort_order) values
('hero','Hero / introduction',true,1),('grill-menu','Kitchen & Grill menu',true,2),('bakery-transition','Bakery transition',true,3),
('bakery-story','Bakery product story',true,4),('bakery-collection','Bakery collection',true,5),('pub-transition','TEM Pub & social experience',true,6),
('find-tem','Location & contact',true,7) on conflict(section_key) do nothing;

drop policy if exists "Public read enabled site sections" on public.site_sections;
create policy "Public read site sections" on public.site_sections for select to anon,authenticated using(true);

drop policy if exists "Read site content" on public.site_content;
create policy "Public read published site content" on public.site_content for select to anon,authenticated using(is_published);
create policy "TEM admin read all site content" on public.site_content for select to authenticated using(private.is_tem_staff(array['owner','manager']));

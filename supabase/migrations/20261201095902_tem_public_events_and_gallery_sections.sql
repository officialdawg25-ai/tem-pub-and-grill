insert into public.site_sections(section_key,label,is_enabled,sort_order) values
('whats-on','Events & promotions',true,7),('gallery','Photo gallery',true,8)
on conflict(section_key) do nothing;
update public.site_sections set sort_order=9 where section_key='find-tem';

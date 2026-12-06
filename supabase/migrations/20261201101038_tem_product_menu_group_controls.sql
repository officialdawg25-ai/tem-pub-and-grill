alter table public.products add column if not exists menu_group text check(menu_group is null or menu_group in ('pork','beef','chicken','wings','sides'));

create unique index if not exists tem_single_owner_membership_idx on public.staff_members(role) where role='owner';

-- Close inherited default Data API grants on private order records.
revoke all on public.orders, public.order_items, public.order_status_history from anon, authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items, public.order_status_history to authenticated;
grant select, insert, update, delete on public.orders, public.order_items, public.order_status_history to service_role;

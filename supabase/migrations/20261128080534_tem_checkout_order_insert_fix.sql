-- Correct checkout transaction ordering: insert parent order before order item snapshots.
-- This also keeps product prices locked between validation and snapshot insertion.
create or replace function public.create_tem_order(
 p_customer_name text,p_customer_phone text,p_items jsonb,p_fulfilment_method text,
 p_customer_email text default null,p_delivery_address text default null,p_customer_note text default null
) returns jsonb language plpgsql security invoker set search_path=''
as $$
declare
 v_settings public.business_settings%rowtype; v_item jsonb; v_product public.products%rowtype;
 v_order_id uuid; v_order_number text; v_subtotal numeric(10,2):=0; v_quantity integer;
begin
 if length(trim(coalesce(p_customer_name,'')))<2 or length(trim(coalesce(p_customer_name,'')))>120 then raise exception 'Please provide a valid customer name'; end if;
 if p_customer_phone is null or length(regexp_replace(p_customer_phone,'[^0-9+]','','g'))<7 or length(p_customer_phone)>30 then raise exception 'Please provide a valid phone number'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>20 then raise exception 'The basket is empty or contains too many items'; end if;
 select * into v_settings from public.business_settings where id=1;
 if not found or not v_settings.orders_enabled then raise exception 'Online ordering is not enabled yet'; end if;
 if p_fulfilment_method is null or p_fulfilment_method not in ('collection','delivery') then raise exception 'Invalid fulfilment method'; end if;
 if p_fulfilment_method='collection' and not v_settings.collection_enabled then raise exception 'Collection is not currently enabled'; end if;
 if p_fulfilment_method='delivery' and (not v_settings.delivery_enabled or length(trim(coalesce(p_delivery_address,'')))<8) then raise exception 'Delivery is not currently available'; end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
  if coalesce(v_item->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'An item in the basket is invalid'; end if;
  if coalesce(v_item->>'quantity','') !~ '^[0-9]{1,2}$' then raise exception 'An item quantity is invalid'; end if;
  v_quantity:=(v_item->>'quantity')::integer;
  if v_quantity<1 or v_quantity>30 then raise exception 'An item quantity is outside the allowed range'; end if;
  select * into v_product from public.products where id=(v_item->>'product_id')::uuid and is_published and is_available and not is_demo for share;
  if not found then raise exception 'One or more items are no longer available'; end if;
  v_subtotal:=v_subtotal+(v_product.price*v_quantity);
 end loop;
 v_order_id:=gen_random_uuid();
 v_order_number:='TEM-'||to_char(now() at time zone 'Africa/Johannesburg','YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
 insert into public.orders(id,order_number,customer_name,customer_phone,customer_email,fulfilment_method,delivery_address,customer_note,status,subtotal,total,currency)
 values(v_order_id,v_order_number,trim(p_customer_name),trim(p_customer_phone),nullif(trim(coalesce(p_customer_email,'')),''),p_fulfilment_method::public.tem_fulfilment_method,nullif(trim(coalesce(p_delivery_address,'')),''),nullif(trim(coalesce(p_customer_note,'')),''),'submitted',v_subtotal,v_subtotal,v_settings.currency);
 for v_item in select value from jsonb_array_elements(p_items) loop
  v_quantity:=(v_item->>'quantity')::integer;
  select * into v_product from public.products where id=(v_item->>'product_id')::uuid and is_published and is_available and not is_demo for share;
  if not found then raise exception 'One or more items are no longer available'; end if;
  insert into public.order_items(order_id,product_id,name,unit_price,quantity,line_total)
  values(v_order_id,v_product.id,v_product.name,v_product.price,v_quantity,v_product.price*v_quantity);
 end loop;
 insert into public.order_status_history(order_id,to_status,note) values(v_order_id,'submitted','Order submitted by customer');
 return jsonb_build_object('order_id',v_order_id,'order_number',v_order_number,'status','submitted','total',v_subtotal,'currency',v_settings.currency);
end;
$$;
revoke all on function public.create_tem_order(text,text,jsonb,text,text,text,text) from public,anon,authenticated;
grant execute on function public.create_tem_order(text,text,jsonb,text,text,text,text) to service_role;

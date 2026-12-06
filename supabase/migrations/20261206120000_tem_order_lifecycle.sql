-- TEM order lifecycle: item preferences, secure collection codes, staff collection
-- verification, staff product availability, counter payments and contact logging.
--
-- Safe to apply on the live project: every change is additive (new columns have
-- defaults, existing functions keep their signatures) and the website/portals
-- detect whether this migration is present before using it.

create extension if not exists pgcrypto with schema extensions;

-- 1. Product preference groups, e.g. "Sauce: With sauce / No sauce".
--    Shape: [{"id":"sauce","label":"Sauce","required":true,"multi":false,
--             "choices":[{"id":"with","label":"With sauce","price":0},{"id":"none","label":"No sauce","price":0}]}]
alter table public.products add column if not exists options jsonb not null default '[]'::jsonb;
alter table public.products drop constraint if exists products_options_is_array;
alter table public.products add constraint products_options_is_array check (jsonb_typeof(options) = 'array');

-- 2. Snapshot of the chosen preferences on each order line (prices are server-computed).
alter table public.order_items add column if not exists options jsonb not null default '[]'::jsonb;
alter table public.order_items add column if not exists item_note text check (item_note is null or length(item_note) <= 200);

-- 3. Collection / handover security. Only a bcrypt hash of each code is stored, in the
--    non-exposed "private" schema, so no browser role (staff included) can ever read it.
create table if not exists private.tem_collection_codes (
  order_id uuid primary key references public.orders(id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now()
);
revoke all on private.tem_collection_codes from public, anon, authenticated;
grant usage on schema private to service_role;
grant select, insert on private.tem_collection_codes to service_role;
alter table public.orders add column if not exists has_collection_code boolean not null default false;
alter table public.orders add column if not exists collection_attempts integer not null default 0;
alter table public.orders add column if not exists collection_locked_until timestamptz;
alter table public.orders add column if not exists collected_at timestamptz;
alter table public.orders add column if not exists collected_by uuid references auth.users(id) on delete set null;
alter table public.orders add column if not exists collection_method text check (collection_method is null or collection_method in ('code','manager_override'));
alter table public.orders add column if not exists payment_method text check (payment_method is null or payment_method in ('payfast','counter'));

-- 4. Audit trail for collection attempts and customer contact.
create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  kind text not null check (kind in ('collection_verified','collection_failed','collection_locked','collection_override','counter_payment','whatsapp_contact','availability_changed')),
  actor uuid references auth.users(id) on delete set null,
  detail text check (detail is null or length(detail) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists order_events_order_idx on public.order_events(order_id, created_at desc);
alter table public.order_events enable row level security;
revoke all on public.order_events from anon;
grant select on public.order_events to authenticated;
drop policy if exists "TEM staff read order events" on public.order_events;
create policy "TEM staff read order events" on public.order_events for select to authenticated
  using (private.is_tem_staff(array['owner','manager','staff']));

-- Staff need to see every product (including unavailable ones) to switch availability.
drop policy if exists "TEM staff read all products" on public.products;
create policy "TEM staff read all products" on public.products for select to authenticated
  using (private.is_tem_staff(array['staff']));

-- 5. Order creation with validated preferences and a one-time collection code.
create or replace function public.create_tem_order(
 p_customer_name text,p_customer_phone text,p_items jsonb,p_fulfilment_method text,
 p_customer_email text default null,p_delivery_address text default null,p_customer_note text default null
) returns jsonb language plpgsql security invoker set search_path=''
as $$
declare
 v_settings public.business_settings%rowtype; v_item jsonb; v_product public.products%rowtype;
 v_order_id uuid; v_order_number text; v_subtotal numeric(10,2):=0; v_quantity integer;
 v_group jsonb; v_choice jsonb; v_selected jsonb; v_selected_ids text[]; v_chosen jsonb; v_extra numeric(10,2);
 v_unit numeric(10,2); v_note text; v_lines jsonb:='[]'::jsonb; v_line jsonb; v_code text; v_choice_id text;
begin
 if length(trim(coalesce(p_customer_name,'')))<2 or length(trim(coalesce(p_customer_name,'')))>120 then raise exception 'Please provide a valid customer name'; end if;
 if p_customer_phone is null or length(regexp_replace(p_customer_phone,'[^0-9+]','','g'))<7 or length(p_customer_phone)>30 then raise exception 'Please provide a valid phone number'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>20 then raise exception 'The basket is empty or contains too many items'; end if;
 select * into v_settings from public.business_settings where id=1;
 if not found or not v_settings.orders_enabled then raise exception 'Online ordering is not enabled yet'; end if;
 if p_fulfilment_method is null or p_fulfilment_method not in ('collection','delivery') then raise exception 'Invalid fulfilment method'; end if;
 if p_fulfilment_method='collection' and not v_settings.collection_enabled then raise exception 'Collection is not currently enabled'; end if;
 if p_fulfilment_method='delivery' and (not v_settings.delivery_enabled or length(trim(coalesce(p_delivery_address,'')))<8) then raise exception 'Delivery is not currently available'; end if;

 -- Validate every line and price it on the server, including preference surcharges.
 for v_item in select value from jsonb_array_elements(p_items) loop
  if coalesce(v_item->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'An item in the basket is invalid'; end if;
  if coalesce(v_item->>'quantity','') !~ '^[0-9]{1,2}$' then raise exception 'An item quantity is invalid'; end if;
  v_quantity:=(v_item->>'quantity')::integer;
  if v_quantity<1 or v_quantity>30 then raise exception 'An item quantity is outside the allowed range'; end if;
  select * into v_product from public.products where id=(v_item->>'product_id')::uuid and is_published and is_available and not is_demo for share;
  if not found then raise exception 'One or more items are no longer available'; end if;

  v_selected:=coalesce(v_item->'options','{}'::jsonb);
  if jsonb_typeof(v_selected)<>'object' then raise exception 'Item preferences are invalid'; end if;
  v_chosen:='[]'::jsonb; v_extra:=0;
  for v_group in select value from jsonb_array_elements(coalesce(v_product.options,'[]'::jsonb)) loop
   if jsonb_typeof(v_selected->(v_group->>'id'))='array' then
     select coalesce(array_agg(x),'{}') into v_selected_ids from jsonb_array_elements_text(v_selected->(v_group->>'id')) x;
   elsif v_selected ? (v_group->>'id') then
     v_selected_ids:=array[v_selected->>(v_group->>'id')];
   else v_selected_ids:='{}';
   end if;
   if coalesce((v_group->>'required')::boolean,false) and cardinality(v_selected_ids)=0 then
     raise exception 'Please choose % for %', lower(coalesce(v_group->>'label','an option')), v_product.name;
   end if;
   if not coalesce((v_group->>'multi')::boolean,false) and cardinality(v_selected_ids)>1 then raise exception 'Only one % can be chosen for %', lower(coalesce(v_group->>'label','option')), v_product.name; end if;
   foreach v_choice_id in array v_selected_ids loop
     select value into v_choice from jsonb_array_elements(coalesce(v_group->'choices','[]'::jsonb)) where value->>'id'=v_choice_id limit 1;
     if v_choice is null then raise exception 'A preference for % is no longer available', v_product.name; end if;
     v_extra:=v_extra+greatest(coalesce((v_choice->>'price')::numeric,0),0);
     v_chosen:=v_chosen||jsonb_build_array(jsonb_build_object('group',v_group->>'label','choice',v_choice->>'label','price',greatest(coalesce((v_choice->>'price')::numeric,0),0)));
     v_choice:=null;
   end loop;
  end loop;
  -- Reject preference keys that do not belong to the product.
  if exists(select 1 from jsonb_object_keys(v_selected) k where not exists(select 1 from jsonb_array_elements(coalesce(v_product.options,'[]'::jsonb)) g where g->>'id'=k)) then
    raise exception 'Item preferences for % are invalid', v_product.name;
  end if;
  v_note:=nullif(left(trim(coalesce(v_item->>'note','')),200),'');
  v_unit:=v_product.price+v_extra;
  v_subtotal:=v_subtotal+(v_unit*v_quantity);
  v_lines:=v_lines||jsonb_build_array(jsonb_build_object('product_id',v_product.id,'name',v_product.name,'unit_price',v_unit,'quantity',v_quantity,'options',v_chosen,'note',v_note));
 end loop;

 v_order_id:=gen_random_uuid();
 v_order_number:='TEM-'||to_char(now() at time zone 'Africa/Johannesburg','YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
 -- Six-digit code from a cryptographic source; only its bcrypt hash is stored.
 v_code:=lpad(((('x'||encode(extensions.gen_random_bytes(4),'hex'))::bit(32)::bigint) % 1000000)::text,6,'0');
 insert into public.orders(id,order_number,customer_name,customer_phone,customer_email,fulfilment_method,delivery_address,customer_note,status,subtotal,total,currency,has_collection_code)
 values(v_order_id,v_order_number,trim(p_customer_name),trim(p_customer_phone),nullif(trim(coalesce(p_customer_email,'')),''),p_fulfilment_method::public.tem_fulfilment_method,nullif(trim(coalesce(p_delivery_address,'')),''),nullif(trim(coalesce(p_customer_note,'')),''),'submitted',v_subtotal,v_subtotal,v_settings.currency,true);
 insert into private.tem_collection_codes(order_id,code_hash) values(v_order_id,extensions.crypt(v_code,extensions.gen_salt('bf',8)));
 for v_line in select value from jsonb_array_elements(v_lines) loop
  insert into public.order_items(order_id,product_id,name,unit_price,quantity,line_total,options,item_note)
  values(v_order_id,(v_line->>'product_id')::uuid,v_line->>'name',(v_line->>'unit_price')::numeric,(v_line->>'quantity')::integer,(v_line->>'unit_price')::numeric*(v_line->>'quantity')::integer,v_line->'options',v_line->>'note');
 end loop;
 insert into public.order_status_history(order_id,to_status,note) values(v_order_id,'submitted','Order submitted by customer');
 return jsonb_build_object('order_id',v_order_id,'order_number',v_order_number,'status','submitted','total',v_subtotal,'currency',v_settings.currency,'collection_code',v_code);
end;
$$;
revoke all on function public.create_tem_order(text,text,jsonb,text,text,text,text) from public,anon,authenticated;
grant execute on function public.create_tem_order(text,text,jsonb,text,text,text,text) to service_role;

-- 6. Staff verify the customer's code at the counter. Five wrong codes lock the
--    order for 15 minutes; every attempt is audited. Unpaid online orders cannot be
--    handed over.
create or replace function public.verify_tem_collection(p_order_id uuid, p_code text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_order public.orders%rowtype; v_uid uuid:=(select auth.uid()); v_hash text;
begin
 if not private.is_tem_staff(array['owner','manager','staff']) then raise exception 'Not authorised'; end if;
 select * into v_order from public.orders where id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 if v_order.status='completed' then return jsonb_build_object('ok',false,'reason','already_collected','collected_at',v_order.collected_at); end if;
 if v_order.status<>'ready' then return jsonb_build_object('ok',false,'reason','not_ready','status',v_order.status); end if;
 if v_order.payment_status not in ('paid','not_required') then return jsonb_build_object('ok',false,'reason','not_paid','payment_status',v_order.payment_status); end if;
 select code_hash into v_hash from private.tem_collection_codes where order_id=p_order_id;
 if v_hash is null then return jsonb_build_object('ok',false,'reason','no_code'); end if;
 if v_order.collection_locked_until is not null and v_order.collection_locked_until>now() then
   return jsonb_build_object('ok',false,'reason','locked','locked_until',v_order.collection_locked_until);
 end if;
 if coalesce(p_code,'') !~ '^[0-9]{6}$' or extensions.crypt(p_code,v_hash)<>v_hash then
   update public.orders set collection_attempts=collection_attempts+1,
     collection_locked_until=case when collection_attempts+1>=5 then now()+interval '15 minutes' else null end
   where id=p_order_id;
   insert into public.order_events(order_id,kind,actor,detail) values(p_order_id,case when v_order.collection_attempts+1>=5 then 'collection_locked' else 'collection_failed' end,v_uid,'Wrong collection code entered');
   return jsonb_build_object('ok',false,'reason',case when v_order.collection_attempts+1>=5 then 'locked' else 'wrong_code' end,'attempts_left',greatest(0,4-v_order.collection_attempts));
 end if;
 update public.orders set status='completed',collected_at=now(),collected_by=v_uid,collection_method='code',collection_attempts=0,collection_locked_until=null,updated_at=now() where id=p_order_id;
 insert into public.order_status_history(order_id,from_status,to_status,changed_by,note) values(p_order_id,'ready','completed',v_uid,'Handed over: collection code verified');
 insert into public.order_events(order_id,kind,actor,detail) values(p_order_id,'collection_verified',v_uid,null);
 return jsonb_build_object('ok',true,'order_number',v_order.order_number);
end;
$$;
revoke all on function public.verify_tem_collection(uuid,text) from public,anon;
grant execute on function public.verify_tem_collection(uuid,text) to authenticated;

-- 7. Owner/manager override when a customer has lost their code (ID checked in person).
create or replace function public.override_tem_collection(p_order_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_order public.orders%rowtype; v_uid uuid:=(select auth.uid());
begin
 if not private.is_tem_staff(array['owner','manager']) then raise exception 'Only an owner or manager can override collection'; end if;
 if length(trim(coalesce(p_reason,'')))<8 then raise exception 'Record why the code could not be used (at least 8 characters)'; end if;
 select * into v_order from public.orders where id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 if v_order.status<>'ready' then raise exception 'Only orders that are ready can be handed over'; end if;
 if v_order.payment_status not in ('paid','not_required') then raise exception 'This order has not been paid'; end if;
 update public.orders set status='completed',collected_at=now(),collected_by=v_uid,collection_method='manager_override',collection_locked_until=null,updated_at=now() where id=p_order_id;
 insert into public.order_status_history(order_id,from_status,to_status,changed_by,note) values(p_order_id,'ready','completed',v_uid,'Handed over by manager override: '||left(trim(p_reason),300));
 insert into public.order_events(order_id,kind,actor,detail) values(p_order_id,'collection_override',v_uid,left(trim(p_reason),500));
 return jsonb_build_object('ok',true,'order_number',v_order.order_number);
end;
$$;
revoke all on function public.override_tem_collection(uuid,text) from public,anon;
grant execute on function public.override_tem_collection(uuid,text) to authenticated;

-- 8. Owner/manager record a payment taken at the counter (cash/card machine).
create or replace function public.record_tem_counter_payment(p_order_id uuid, p_reference text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_order public.orders%rowtype; v_uid uuid:=(select auth.uid());
begin
 if not private.is_tem_staff(array['owner','manager']) then raise exception 'Only an owner or manager can record counter payments'; end if;
 select * into v_order from public.orders where id=p_order_id for update;
 if not found then raise exception 'Order not found'; end if;
 if v_order.payment_status='paid' then raise exception 'This order is already paid'; end if;
 if v_order.status='cancelled' then raise exception 'This order was cancelled'; end if;
 update public.orders set payment_status='paid',payment_method='counter',updated_at=now() where id=p_order_id;
 insert into public.order_events(order_id,kind,actor,detail) values(p_order_id,'counter_payment',v_uid,nullif(left(trim(coalesce(p_reference,'')),200),''));
 return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.record_tem_counter_payment(uuid,text) from public,anon;
grant execute on function public.record_tem_counter_payment(uuid,text) to authenticated;

-- 9. Any active staff member can switch a product's availability (and nothing else).
create or replace function public.set_tem_product_availability(p_product_id uuid, p_available boolean)
returns jsonb language plpgsql security definer set search_path=''
as $$
begin
 if not private.is_tem_staff(array['owner','manager','staff']) then raise exception 'Not authorised'; end if;
 update public.products set is_available=coalesce(p_available,false),updated_at=now() where id=p_product_id;
 if not found then raise exception 'Product not found'; end if;
 return jsonb_build_object('ok',true,'is_available',coalesce(p_available,false));
end;
$$;
revoke all on function public.set_tem_product_availability(uuid,boolean) from public,anon;
grant execute on function public.set_tem_product_availability(uuid,boolean) to authenticated;

-- 10. Record that staff contacted a customer on WhatsApp (the message itself is sent
--     from the staff member's own WhatsApp; nothing is sent automatically).
create or replace function public.log_tem_order_contact(p_order_id uuid, p_detail text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if not private.is_tem_staff(array['owner','manager','staff']) then raise exception 'Not authorised'; end if;
 insert into public.order_events(order_id,kind,actor,detail) values(p_order_id,'whatsapp_contact',(select auth.uid()),left(coalesce(p_detail,''),500));
end;
$$;
revoke all on function public.log_tem_order_contact(uuid,text) from public,anon;
grant execute on function public.log_tem_order_contact(uuid,text) to authenticated;

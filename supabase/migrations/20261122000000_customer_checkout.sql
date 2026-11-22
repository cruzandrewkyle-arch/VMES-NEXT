alter table public.reservations
  add column if not exists customer_name text,
  add column if not exists customer_email text,
  add column if not exists fulfillment_type text not null default 'pickup',
  add column if not exists delivery_location text,
  add column if not exists delivery_floor text,
  add column if not exists delivery_room text,
  add column if not exists delivery_instructions text,
  add column if not exists payment_method text not null default 'cash_on_pickup',
  add column if not exists order_group_id uuid not null default pg_catalog.gen_random_uuid();

alter table public.reservations
  drop constraint if exists reservations_fulfillment_type_check,
  add constraint reservations_fulfillment_type_check
    check (fulfillment_type in ('pickup', 'delivery')),
  drop constraint if exists reservations_payment_method_check,
  add constraint reservations_payment_method_check
    check (payment_method in ('cash_on_delivery', 'cash_on_pickup', 'gcash'));

alter table public.reservation_items
  add column if not exists unit_price numeric(10, 2) not null default 0,
  add column if not exists line_total numeric(10, 2) not null default 0;

create index if not exists reservations_user_status_created_at_idx
  on public.reservations (user_id, status, created_at desc);
create index if not exists reservations_order_group_id_idx
  on public.reservations (order_group_id);

alter table public.reservations enable row level security;
alter table public.reservation_items enable row level security;

drop policy if exists "Customers can read own reservations" on public.reservations;
create policy "Customers can read own reservations"
on public.reservations for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Customers can read own reservation items" on public.reservation_items;
create policy "Customers can read own reservation items"
on public.reservation_items for select to authenticated
using (
  exists (
    select 1
    from public.reservations
    where reservations.id = reservation_items.reservation_id
      and reservations.user_id = (select auth.uid())
  )
);

create or replace function public.place_customer_order(
  p_cart jsonb,
  p_customer_name text,
  p_customer_email text,
  p_fulfillment_type text,
  p_pickup_date date,
  p_pickup_time text,
  p_delivery_location text,
  p_delivery_floor text,
  p_delivery_room text,
  p_delivery_instructions text,
  p_payment_method text
)
returns table(reference_code text, store text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store public.store_t;
  v_item public.menu_items%rowtype;
  v_cart_item jsonb;
  v_flavors jsonb;
  v_flavor text;
  v_flavor_list text[];
  v_item_name text;
  v_add_rice boolean;
  v_add_water boolean;
  v_quantity integer;
  v_unit_price numeric(10, 2);
  v_order_total numeric(10, 2);
  v_order_id bigint;
  v_reference_code text;
  v_pickup_time time;
  v_is_delivery boolean;
  v_user_id uuid;
  v_order_group_id uuid;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Sign in is required to place an order';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text, 0)
  );
  if exists (
    select 1
    from public.reservations
    where user_id = v_user_id
      and status::text in ('pending', 'preparing', 'ready')
  ) then
    raise exception 'An active order already exists. Wait until it is received or cancelled before ordering again.';
  end if;
  v_order_group_id := pg_catalog.gen_random_uuid();

  if p_customer_name is null or pg_catalog.length(pg_catalog.btrim(p_customer_name)) not between 2 and 100
    or p_customer_email is null
    or pg_catalog.lower(pg_catalog.btrim(p_customer_email)) !~ '^[^[:space:]@]+@dlsau[.]edu[.]ph$'
    or pg_catalog.length(pg_catalog.btrim(p_customer_email)) > 254 then
    raise exception 'Enter a valid name and DLSAU email';
  end if;

  v_is_delivery := p_fulfillment_type = 'delivery';
  if p_fulfillment_type is null
    or p_payment_method is null
    or p_fulfillment_type not in ('pickup', 'delivery')
    or (v_is_delivery and (
      p_delivery_location is null or pg_catalog.length(pg_catalog.btrim(p_delivery_location)) not between 2 and 160
      or p_delivery_floor is null or pg_catalog.length(pg_catalog.btrim(p_delivery_floor)) not between 1 and 40
      or p_delivery_room is null or pg_catalog.length(pg_catalog.btrim(p_delivery_room)) not between 1 and 40
      or pg_catalog.length(coalesce(p_delivery_instructions, '')) > 300
    ))
    or (not v_is_delivery and p_payment_method not in ('cash_on_pickup', 'gcash'))
    or (v_is_delivery and p_payment_method not in ('cash_on_delivery', 'gcash')) then
    raise exception 'Invalid fulfillment, delivery, or payment details';
  end if;

  if p_pickup_date is null or p_pickup_time is null
    or p_pickup_time !~ '^[0-9]{2}:[0-9]{2}(:[0-9]{2})?$' then
    raise exception 'Choose a valid date and time slot';
  end if;
  v_pickup_time := p_pickup_time::time;

  if not exists (
    select 1
    from public.pickup_slots as slot
    where slot.is_active
      and slot.slot_time = v_pickup_time
  ) then
    raise exception 'The selected time slot is no longer available';
  end if;

  if (p_pickup_date + v_pickup_time) at time zone 'Asia/Manila' <= pg_catalog.now() then
    raise exception 'Choose a future scheduled date and time';
  end if;

  if p_cart is null or pg_catalog.jsonb_typeof(p_cart) <> 'array' then
    raise exception 'Your cart is empty or invalid';
  end if;
  if pg_catalog.jsonb_array_length(p_cart) not between 1 and 40 then
    raise exception 'Your cart is empty or invalid';
  end if;

  for v_cart_item in
    select value from pg_catalog.jsonb_array_elements(p_cart) as cart_item(value)
  loop
    if coalesce(v_cart_item ->> 'id', '') !~ '^[0-9]{1,18}$'
      or coalesce(v_cart_item ->> 'qty', '') !~ '^[0-9]{1,2}$' then
      raise exception 'Your cart contains an invalid item or quantity';
    end if;
    v_quantity := (v_cart_item ->> 'qty')::integer;
    if v_quantity not between 1 and 99 then
      raise exception 'Your cart contains an invalid item or quantity';
    end if;
    if coalesce(v_cart_item -> 'addOns' ->> 'extraRice', 'false') not in ('true', 'false')
      or coalesce(v_cart_item -> 'addOns' ->> 'water', 'false') not in ('true', 'false') then
      raise exception 'Your cart contains invalid extras';
    end if;
    select menu_item.* into v_item
    from public.menu_items as menu_item
    where menu_item.id = (v_cart_item ->> 'id')::bigint
      and menu_item.is_available;
    if not found then
      raise exception 'An item in your cart is no longer available';
    end if;
  end loop;

  foreach v_store in array array[
    'VMES'::public.store_t,
    'Siomai House'::public.store_t,
    'Potato Corner'::public.store_t
  ]
  loop
    if not exists (
      select 1
      from pg_catalog.jsonb_array_elements(p_cart) as cart_item(value)
      join public.menu_items as menu_item
        on menu_item.id::text = cart_item.value ->> 'id'
      where menu_item.store = v_store
    ) then
      continue;
    end if;

    v_order_total := 0;
    for v_cart_item in
      select value
      from pg_catalog.jsonb_array_elements(p_cart) as cart_item(value)
      where exists (
        select 1
        from public.menu_items as menu_item
        where menu_item.id::text = cart_item.value ->> 'id'
          and menu_item.store = v_store
      )
    loop
      select menu_item.* into v_item
      from public.menu_items as menu_item
      where menu_item.id = (v_cart_item ->> 'id')::bigint
        and menu_item.is_available
        and menu_item.store = v_store;
      if not found then
        raise exception 'An item in your cart is no longer available';
      end if;

      v_quantity := (v_cart_item ->> 'qty')::integer;
      if coalesce(v_cart_item -> 'addOns' ->> 'extraRice', 'false') not in ('true', 'false')
        or coalesce(v_cart_item -> 'addOns' ->> 'water', 'false') not in ('true', 'false') then
        raise exception 'Your cart contains invalid extras';
      end if;
      v_add_rice := coalesce((v_cart_item -> 'addOns' ->> 'extraRice')::boolean, false);
      v_add_water := coalesce((v_cart_item -> 'addOns' ->> 'water')::boolean, false);
      if (v_add_rice and v_item.store <> 'VMES'::public.store_t
          and not (v_item.store = 'Siomai House'::public.store_t and pg_catalog.lower(v_item.name) = 'pork-shrimp siomai'))
        or (v_add_water and v_item.store <> 'VMES'::public.store_t) then
        raise exception 'An item in your cart has invalid extras';
      end if;

      v_flavors := coalesce(v_cart_item -> 'flavors', '[]'::jsonb);
      if pg_catalog.jsonb_typeof(v_flavors) <> 'array' then
        raise exception 'Your cart contains invalid flavor choices';
      end if;
      v_flavor_list := array[]::text[];
      for v_flavor in select value #>> '{}' from pg_catalog.jsonb_array_elements(v_flavors)
      loop
        if v_flavor is null
          or v_flavor not in ('Cheese', 'Sour n Cream', 'BBQ', 'White Cheddar', 'Sweet Corn', 'Chili BBQ', 'Chili Cheese', 'Sour Cheese')
          or v_flavor = any(v_flavor_list) then
          raise exception 'Your cart contains invalid flavor choices';
        end if;
        v_flavor_list := pg_catalog.array_append(v_flavor_list, v_flavor);
      end loop;

      if v_item.store = 'Potato Corner'::public.store_t then
        if v_item.name not in (
          'Flavored Fries - Regular', 'Flavored Fries - Large', 'Flavored Fries - Jumbo',
          'Flavored Fries - Mega', 'Flavored Fries - Giga', 'Flavored Fries - Tera'
        ) or pg_catalog.cardinality(v_flavor_list) <> (case
          when v_item.name in ('Flavored Fries - Regular', 'Flavored Fries - Large', 'Flavored Fries - Jumbo') then 1
          when v_item.name in ('Flavored Fries - Mega', 'Flavored Fries - Giga') then 2
          else 3
        end) then
          raise exception 'Choose the required number of flavors for your fries';
        end if;
      elsif pg_catalog.cardinality(v_flavor_list) > 0 then
        raise exception 'Flavor choices are only available for flavored fries';
      end if;

      v_unit_price := v_item.price
        + case when v_add_rice then 15 else 0 end
        + case when v_add_water then 20 else 0 end;
      v_order_total := v_order_total + (v_unit_price * v_quantity);
    end loop;

    v_reference_code := 'VMES-' || pg_catalog.upper(
      pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 10)
    );
    insert into public.reservations (
      reference_code, order_group_id, user_id, store, pickup_date, pickup_time, total_amount,
      customer_name, customer_email, fulfillment_type, delivery_location,
      delivery_floor, delivery_room, delivery_instructions, payment_method
    )
    values (
      v_reference_code, v_order_group_id, v_user_id, v_store, p_pickup_date, v_pickup_time, v_order_total,
      pg_catalog.btrim(p_customer_name), pg_catalog.lower(pg_catalog.btrim(p_customer_email)),
      p_fulfillment_type,
      case when v_is_delivery then pg_catalog.btrim(p_delivery_location) else null end,
      case when v_is_delivery then pg_catalog.btrim(p_delivery_floor) else null end,
      case when v_is_delivery then pg_catalog.btrim(p_delivery_room) else null end,
      case when v_is_delivery then nullif(pg_catalog.btrim(p_delivery_instructions), '') else null end,
      p_payment_method
    )
    returning id into v_order_id;

    for v_cart_item in
      select value
      from pg_catalog.jsonb_array_elements(p_cart) as cart_item(value)
      where exists (
        select 1
        from public.menu_items as menu_item
        where menu_item.id::text = cart_item.value ->> 'id'
          and menu_item.store = v_store
      )
    loop
      select menu_item.* into v_item
      from public.menu_items as menu_item
      where menu_item.id = (v_cart_item ->> 'id')::bigint;
      v_quantity := (v_cart_item ->> 'qty')::integer;
      v_add_rice := coalesce((v_cart_item -> 'addOns' ->> 'extraRice')::boolean, false);
      v_add_water := coalesce((v_cart_item -> 'addOns' ->> 'water')::boolean, false);
      v_flavors := coalesce(v_cart_item -> 'flavors', '[]'::jsonb);
      v_unit_price := v_item.price
        + case when v_add_rice then 15 else 0 end
        + case when v_add_water then 20 else 0 end;
      v_item_name := case
        when v_item.store = 'Potato Corner'::public.store_t
          then pg_catalog.replace(v_item.name, 'Flavored Fries - ', '') || ' Flavored Fries'
        else v_item.name
      end;
      if v_add_rice then v_item_name := v_item_name || ' (Extra rice)'; end if;
      if v_add_water then
        v_item_name := v_item_name || case when v_add_rice then ', Water)' else ' (Water)' end;
      end if;
      if pg_catalog.jsonb_array_length(v_flavors) > 0 then
        select pg_catalog.array_agg(value #>> '{}' order by ordinality)
          into v_flavor_list
        from pg_catalog.jsonb_array_elements(v_flavors) with ordinality as flavor(value, ordinality);
        v_item_name := v_item_name || ' - ' || pg_catalog.array_to_string(v_flavor_list, ', ');
      end if;

      insert into public.reservation_items (reservation_id, item_name, quantity, unit_price, line_total)
      values (v_order_id, v_item_name, v_quantity, v_unit_price, v_unit_price * v_quantity);
    end loop;

    reference_code := v_reference_code;
    store := v_store::text;
    return next;
  end loop;
end;
$$;

revoke all on function public.place_customer_order(
  jsonb, text, text, text, date, text, text, text, text, text, text
) from public;
grant execute on function public.place_customer_order(
  jsonb, text, text, text, date, text, text, text, text, text, text
) to authenticated;

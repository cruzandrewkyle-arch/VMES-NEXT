begin;

do $$
declare
  function_identity text;
begin
  for function_identity in
    select procedure.oid::pg_catalog.regprocedure::text
    from pg_catalog.pg_proc as procedure
    join pg_catalog.pg_namespace as namespace
      on namespace.oid = procedure.pronamespace
    where namespace.nspname = 'public'
      and procedure.proname = 'admin_save_menu_item'
  loop
    execute pg_catalog.format('drop function %s', function_identity);
  end loop;
end
$$;

create function public.admin_save_menu_item(
  p_id bigint,
  p_name text,
  p_price numeric,
  p_store text,
  p_image text,
  p_stock_quantity integer,
  p_is_available boolean
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved_id bigint;
begin
  if not public.is_active_admin() then
    raise exception 'Administrator access required';
  end if;
  if (p_id is not null and p_id < 1)
    or p_name is null or pg_catalog.length(pg_catalog.btrim(p_name)) not between 1 and 100
    or p_price is null or p_price <= 0 or p_price > 999999.99
    or p_store is null
    or not exists (
      select 1
      from pg_catalog.pg_enum as enum_value
      join pg_catalog.pg_type as enum_type on enum_type.oid = enum_value.enumtypid
      join pg_catalog.pg_namespace as enum_namespace on enum_namespace.oid = enum_type.typnamespace
      where enum_namespace.nspname = 'public'
        and enum_type.typname = 'store_t'
        and enum_value.enumlabel::text = p_store
    )
    or (p_stock_quantity is not null and (p_stock_quantity < 0 or p_stock_quantity > 9999999))
    or p_is_available is null then
    raise exception 'Invalid menu item';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(20261120, 2);
  if coalesce(p_id, 0) > 0 then
    update public.menu_items
    set name = pg_catalog.btrim(p_name),
        price = p_price,
        store = p_store::public.store_t,
        image = p_image,
        stock_quantity = p_stock_quantity,
        is_available = p_is_available
    where id = p_id
    returning id into saved_id;
    if not found then
      raise exception 'Menu item not found';
    end if;
  else
    insert into public.menu_items (
      name, price, store, image, stock_quantity, is_available
    )
    values (
      pg_catalog.btrim(p_name), p_price, p_store::public.store_t,
      p_image, p_stock_quantity, p_is_available
    )
    returning id into saved_id;
  end if;

  return saved_id;
end;
$$;

create or replace function public.admin_menu_action(p_id bigint, p_action text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_available boolean;
  item_image text;
begin
  if not public.is_active_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_id is null or p_id < 1 or p_action is null
    or p_action not in ('delete_item', 'toggle_available') then
    raise exception 'Invalid menu action';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(20261120, 2);
  select is_available, image
  into item_available, item_image
  from public.menu_items
  where id = p_id
  for update;

  if not found then
    raise exception 'Menu item not found';
  end if;

  if p_action = 'delete_item' then
    delete from public.menu_items where id = p_id;
  else
    update public.menu_items
    set is_available = not item_available
    where id = p_id;
  end if;

  return item_image;
end;
$$;

revoke all on function public.admin_save_menu_item(bigint, text, numeric, text, text, integer, boolean) from public;
revoke all on function public.admin_menu_action(bigint, text) from public;
grant execute on function public.admin_save_menu_item(bigint, text, numeric, text, text, integer, boolean) to authenticated;
grant execute on function public.admin_menu_action(bigint, text) to authenticated;

alter table public.menu_items drop column if exists is_special;

commit;

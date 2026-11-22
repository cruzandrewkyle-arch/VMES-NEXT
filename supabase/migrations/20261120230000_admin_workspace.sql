create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and status = 'active'
  );
$$;

revoke all on function public.is_active_admin() from public;
grant execute on function public.is_active_admin() to authenticated;

alter table public.profiles enable row level security;
alter table public.menu_items enable row level security;
alter table public.reservations enable row level security;
alter table public.reservation_items enable row level security;

drop policy if exists "Admin can read profiles" on public.profiles;
create policy "Admin can read profiles"
on public.profiles for select to authenticated
using ((select public.is_active_admin()));

drop policy if exists "Admin can read menu items" on public.menu_items;
create policy "Admin can read menu items"
on public.menu_items for select to authenticated
using ((select public.is_active_admin()));

drop policy if exists "Admin can manage menu items" on public.menu_items;
create policy "Admin can manage menu items"
on public.menu_items for all to authenticated
using ((select public.is_active_admin()))
with check ((select public.is_active_admin()));

drop policy if exists "Admin can read reservations" on public.reservations;
create policy "Admin can read reservations"
on public.reservations for select to authenticated
using ((select public.is_active_admin()));

drop policy if exists "Admin can read reservation items" on public.reservation_items;
create policy "Admin can read reservation items"
on public.reservation_items for select to authenticated
using ((select public.is_active_admin()));

create or replace function public.admin_update_account_access(
  p_profile_id uuid,
  p_action text,
  p_value text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_role text;
  target_status text;
  active_admin_count bigint;
  removes_admin boolean;
begin
  if not public.is_active_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_profile_id is null or p_profile_id = (select auth.uid()) then
    raise exception 'You cannot change your own account from this page';
  end if;
  if p_action is null or p_value is null
    or (p_action = 'set_role' and p_value not in ('customer', 'admin'))
    or (p_action = 'set_status' and p_value not in ('active', 'inactive'))
    or p_action not in ('set_role', 'set_status') then
    raise exception 'Invalid account change';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(20261120, 1);
  select role, status into target_role, target_status
  from public.profiles
  where id = p_profile_id
  for update;

  if not found then
    raise exception 'Account not found';
  end if;

  removes_admin := target_role = 'admin'
    and target_status = 'active'
    and ((p_action = 'set_role' and p_value <> 'admin')
      or (p_action = 'set_status' and p_value <> 'active'));

  if removes_admin then
    select count(*) into active_admin_count
    from public.profiles
    where role = 'admin' and status = 'active';
    if active_admin_count <= 1 then
      raise exception 'At least one active admin account must remain';
    end if;
  end if;

  if p_action = 'set_role' then
    update public.profiles set role = p_value::public.role_t where id = p_profile_id;
  else
    update public.profiles set status = p_value::public.user_status_t where id = p_profile_id;
  end if;
end;
$$;

create or replace function public.admin_save_menu_item(
  p_id bigint,
  p_name text,
  p_price numeric,
  p_store text,
  p_image text,
  p_is_available boolean,
  p_is_special boolean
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
  if p_name is null or pg_catalog.length(pg_catalog.btrim(p_name)) not between 1 and 100
    or p_price is null or p_price <= 0 or p_price > 999999.99
    or p_store is null or p_store not in ('VMES', 'Siomai House', 'Potato Corner')
    or p_is_available is null or p_is_special is null
    or (p_is_special and not p_is_available) then
    raise exception 'Invalid menu item';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(20261120, 2);
  if p_is_special then
    update public.menu_items set is_special = false where store = p_store::public.store_t;
  end if;

  if coalesce(p_id, 0) > 0 then
    update public.menu_items
    set name = pg_catalog.btrim(p_name),
        price = p_price,
        store = p_store::public.store_t,
        image = p_image,
        is_available = p_is_available,
        is_special = p_is_special
    where id = p_id
    returning id into saved_id;
    if not found then
      raise exception 'Menu item not found';
    end if;
  else
    insert into public.menu_items (name, price, store, image, is_available, is_special)
    values (pg_catalog.btrim(p_name), p_price, p_store::public.store_t, p_image, p_is_available, p_is_special)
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
  item_store text;
  item_available boolean;
  item_special boolean;
  item_image text;
begin
  if not public.is_active_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_id is null or p_id < 1 or p_action is null
    or p_action not in ('delete_item', 'toggle_available', 'toggle_special') then
    raise exception 'Invalid menu action';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(20261120, 2);
  select store, is_available, is_special, image
  into item_store, item_available, item_special, item_image
  from public.menu_items
  where id = p_id
  for update;

  if not found then
    raise exception 'Menu item not found';
  end if;

  if p_action = 'delete_item' then
    delete from public.menu_items where id = p_id;
  elsif p_action = 'toggle_available' then
    update public.menu_items
    set is_available = not item_available,
        is_special = case when item_available then false else item_special end
    where id = p_id;
  elsif item_special then
    update public.menu_items set is_special = false where id = p_id;
  elsif not item_available then
    raise exception 'Make the item available before setting it as today''s special';
  else
    update public.menu_items set is_special = false where store = item_store::public.store_t;
    update public.menu_items set is_special = true where id = p_id;
  end if;

  return item_image;
end;
$$;

create or replace function public.admin_update_reservation_status(
  p_reservation_id bigint,
  p_next_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_status text;
  transition_allowed boolean;
  status_type text;
begin
  if not public.is_active_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_reservation_id is null or p_reservation_id < 1 then
    raise exception 'Invalid reservation';
  end if;

  select status::text into current_status
  from public.reservations
  where id = p_reservation_id
  for update;

  if not found then
    raise exception 'Reservation not found';
  end if;

  transition_allowed := case current_status
    when 'pending' then p_next_status in ('preparing', 'cancelled')
    when 'preparing' then p_next_status in ('ready', 'cancelled')
    when 'ready' then p_next_status in ('collected', 'cancelled')
    else false
  end;
  if transition_allowed is distinct from true then
    raise exception 'That status change is not allowed';
  end if;

  select pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
  into status_type
  from pg_catalog.pg_attribute as attribute
  where attribute.attrelid = 'public.reservations'::pg_catalog.regclass
    and attribute.attname = 'status'
    and not attribute.attisdropped;

  if status_type is null then
    raise exception 'Reservation status column is unavailable';
  end if;

  execute pg_catalog.format(
    'update public.reservations set status = $1::%s where id = $2',
    status_type
  ) using p_next_status, p_reservation_id;
end;
$$;

revoke all on function public.admin_update_account_access(uuid, text, text) from public;
revoke all on function public.admin_save_menu_item(bigint, text, numeric, text, text, boolean, boolean) from public;
revoke all on function public.admin_menu_action(bigint, text) from public;
revoke all on function public.admin_update_reservation_status(bigint, text) from public;
grant execute on function public.admin_update_account_access(uuid, text, text) to authenticated;
grant execute on function public.admin_save_menu_item(bigint, text, numeric, text, text, boolean, boolean) to authenticated;
grant execute on function public.admin_menu_action(bigint, text) to authenticated;
grant execute on function public.admin_update_reservation_status(bigint, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu', 'menu', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Admins can upload menu images" on storage.objects;
create policy "Admins can upload menu images"
on storage.objects for insert to authenticated
with check (bucket_id = 'menu' and (select public.is_active_admin()));

drop policy if exists "Admins can update menu images" on storage.objects;
create policy "Admins can update menu images"
on storage.objects for update to authenticated
using (bucket_id = 'menu' and (select public.is_active_admin()))
with check (bucket_id = 'menu' and (select public.is_active_admin()));

drop policy if exists "Admins can delete menu images" on storage.objects;
create policy "Admins can delete menu images"
on storage.objects for delete to authenticated
using (bucket_id = 'menu' and (select public.is_active_admin()));

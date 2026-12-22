create or replace function public.admin_receive_order_group(
  p_order_group_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  ready_count integer;
  not_ready_count integer;
  status_type text;
begin
  if not public.is_active_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_order_group_id is null then
    raise exception 'Invalid order';
  end if;

  perform reservation.id
  from public.reservations as reservation
  where reservation.order_group_id = p_order_group_id
  for update;

  if not found then
    raise exception 'Order not found';
  end if;

  select
    count(*) filter (where reservation.status::text = 'ready'),
    count(*) filter (where reservation.status::text not in ('ready', 'collected'))
  into ready_count, not_ready_count
  from public.reservations as reservation
  where reservation.order_group_id = p_order_group_id;

  if not_ready_count > 0 then
    raise exception 'Order is not ready to be received';
  end if;
  if ready_count = 0 then
    return 'already_received';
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
    'update public.reservations set status = $1::%s where order_group_id = $2 and status::text = $3',
    status_type
  ) using 'collected', p_order_group_id, 'ready';

  return 'received';
end;
$$;

revoke all on function public.admin_receive_order_group(uuid) from public;
grant execute on function public.admin_receive_order_group(uuid) to authenticated;

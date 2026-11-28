begin;

update public.menu_items as item
set price = desired.price,
    is_available = true,
    is_special = false
from (
  values
    ('Flavored Fries - Regular', 45.00),
    ('Flavored Fries - Tera', 255.00)
) as desired(name, price)
where item.store = 'Potato Corner'::public.store_t
  and item.is_addon = false
  and lower(item.name) = lower(desired.name);

insert into public.menu_items (name, price, store, is_available, is_special)
select desired.name, desired.price, 'Potato Corner'::public.store_t, true, false
from (
  values
    ('Flavored Fries - Regular', 45.00),
    ('Flavored Fries - Tera', 255.00)
) as desired(name, price)
where not exists (
  select 1
  from public.menu_items as existing
  where existing.store = 'Potato Corner'::public.store_t
    and existing.is_addon = false
    and lower(existing.name) = lower(desired.name)
);

commit;

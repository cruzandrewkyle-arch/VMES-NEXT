begin;

update public.menu_items
set price = 100.00
where store = 'VMES'::public.store_t
  and lower(name) = lower('Chicken Adobo');

with daily_items(name, price) as (
  values
    ('Pork Nilaga', 100.00),
    ('Chicken Alamax', 100.00),
    ('Spicy Chicken', 100.00),
    ('Chicken Adobo sa Gata', 100.00),
    ('Pork Pochero', 100.00),
    ('Pork Estufado', 100.00),
    ('Boneless Bangus', 100.00),
    ('Pakbet', 100.00),
    ('Upo Guisado', 100.00),
    ('Ginataang Puso', 100.00),
    ('Fried Fish', 100.00),
    ('Beef Nilaga', 115.00),
    ('Adobong Pusit', 100.00),
    ('Pork Asado', 100.00),
    ('Korean Pork', 100.00),
    ('Pork Stew', 100.00),
    ('Chicken Tonkatsu', 100.00),
    ('Chicken with Lemon', 100.00),
    ('Tortang Talong', 100.00),
    ('Ginataang Kalabasa''t Sitaw', 100.00),
    ('Guisado Petchay', 100.00),
    ('Pork Sinigang', 100.00),
    ('Pork Teriyaki', 100.00),
    ('Meatballs Curry', 100.00),
    ('Pork Kilawin', 100.00),
    ('Beef Estufado', 115.00),
    ('Fish Sweet & Sour', 100.00),
    ('Monggo Guisado', 100.00),
    ('Ampalaya Guisado', 100.00),
    ('Mixed Vegetables', 100.00),
    ('Lumpia Togue', 100.00),
    ('Salmon Heads Sigang', 100.00),
    ('Chicken Adobo Gizzard', 100.00),
    ('Escabeche Fish', 100.00),
    ('Pork with Broccoli', 100.00),
    ('Pork Lechon', 100.00),
    ('Laing', 100.00),
    ('Guisado Repolyo', 100.00),
    ('Adobong Kangkong', 100.00),
    ('Monggo', 100.00),
    ('Pork Tenderloin', 100.00),
    ('Beef Steak', 115.00),
    ('Pork Chop with White Sauce', 100.00),
    ('Chicken Curry', 100.00),
    ('Buttered Chicken', 100.00),
    ('Chicken Afritada', 100.00),
    ('Togue Guisado', 100.00),
    ('Chicken Tinola', 100.00),
    ('Bicol Express', 100.00),
    ('Pork Kare Kare', 100.00),
    ('Pork Giniling', 100.00),
    ('Beef Caldereta', 115.00),
    ('Lechon Paksiw', 100.00),
    ('Chicken Hawaiian', 100.00),
    ('Chopsuey', 100.00),
    ('Misua''t Patola', 100.00),
    ('Gising Gising', 100.00),
    ('Sinigang sa Miso', 100.00),
    ('Pork Dinuguan', 100.00),
    ('Bopis', 100.00),
    ('Pork Menudo', 100.00),
    ('Chicken Teriyaki', 100.00),
    ('Chicken Buffalo', 100.00),
    ('Sayote Guisado', 100.00),
    ('Sinigang na Hipon', 100.00),
    ('Chicken Mechado', 100.00),
    ('Chicken Adobo', 100.00),
    ('Pork Sisig', 100.00),
    ('Pork Lechon Kawali', 100.00),
    ('Sweet & Sour Pork', 100.00),
    ('Korean Chicken', 100.00),
    ('Adobong Sitaw', 100.00),
    ('Gata Langka', 100.00)
)
insert into public.menu_items (name, price, store, is_available, is_special)
select daily_items.name, daily_items.price, 'VMES'::public.store_t, true, false
from daily_items
where not exists (
  select 1
  from public.menu_items as existing
  where existing.store = 'VMES'::public.store_t
    and lower(existing.name) = lower(daily_items.name)
);

delete from public.menu_items
where store = 'Potato Corner'::public.store_t
  and lower(name) not in (
    'flavored fries - regular',
    'flavored fries - large',
    'flavored fries - jumbo',
    'flavored fries - mega',
    'flavored fries - giga',
    'flavored fries - tera'
  );

update public.menu_items
set price = case lower(name)
      when 'flavored fries - regular' then 45.00
      when 'flavored fries - large' then 70.00
      when 'flavored fries - jumbo' then 99.00
      when 'flavored fries - mega' then 130.00
      when 'flavored fries - giga' then 205.00
      when 'flavored fries - tera' then 255.00
    end,
    is_available = true,
    is_special = false
where store = 'Potato Corner'::public.store_t
  and lower(name) in (
    'flavored fries - regular',
    'flavored fries - large',
    'flavored fries - jumbo',
    'flavored fries - mega',
    'flavored fries - giga',
    'flavored fries - tera'
  );

insert into public.menu_items (name, price, store, is_available, is_special)
select desired.name, desired.price, 'Potato Corner'::public.store_t, true, false
from (
  values
    ('Flavored Fries - Regular', 45.00),
    ('Flavored Fries - Large', 70.00),
    ('Flavored Fries - Jumbo', 99.00),
    ('Flavored Fries - Mega', 130.00),
    ('Flavored Fries - Giga', 205.00),
    ('Flavored Fries - Tera', 255.00)
) as desired(name, price)
where not exists (
  select 1
  from public.menu_items as existing
  where existing.store = 'Potato Corner'::public.store_t
    and lower(existing.name) = lower(desired.name)
);

delete from public.menu_items
where store = 'Siomai House'::public.store_t
  and lower(name) not in ('pork-shrimp siomai', 'gulaman');

update public.menu_items
set price = case lower(name)
      when 'pork-shrimp siomai' then 60.00
      when 'gulaman' then 20.00
    end,
    is_available = true,
    is_special = false
where store = 'Siomai House'::public.store_t
  and lower(name) in ('pork-shrimp siomai', 'gulaman');

insert into public.menu_items (name, price, store, is_available, is_special)
select desired.name, desired.price, 'Siomai House'::public.store_t, true, false
from (
  values
    ('Pork-Shrimp Siomai', 60.00),
    ('Gulaman', 20.00)
) as desired(name, price)
where not exists (
  select 1
  from public.menu_items as existing
  where existing.store = 'Siomai House'::public.store_t
    and lower(existing.name) = lower(desired.name)
);

commit;

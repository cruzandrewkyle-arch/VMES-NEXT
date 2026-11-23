create or replace function public.format_reservation_reference()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.reference_code := 'VMES-' || pg_catalog.upper(
    pg_catalog.substr(
      pg_catalog.replace(pg_catalog.regexp_replace(coalesce(new.reference_code, ''), '^VMES-', ''), '-', ''),
      1,
      6
    )
  );
  return new;
end;
$$;

drop trigger if exists format_reservation_reference on public.reservations;
create trigger format_reservation_reference
before insert on public.reservations
for each row execute function public.format_reservation_reference();

update public.reservations
set reference_code = 'VMES-' || pg_catalog.upper(
  pg_catalog.substr(
    pg_catalog.replace(pg_catalog.regexp_replace(coalesce(reference_code, ''), '^VMES-', ''), '-', ''),
    1,
    6
  )
)
where reference_code !~ '^VMES-[A-Z0-9]{6}$';

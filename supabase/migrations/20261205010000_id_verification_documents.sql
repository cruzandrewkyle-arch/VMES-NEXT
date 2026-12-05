insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('id-verification', 'id-verification', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = 8388608,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create table if not exists public.id_verification_documents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  storage_path text unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired')),
  uploaded_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  reviewed_at timestamptz,
  constraint id_verification_documents_user_path
    check (storage_path is null or storage_path like user_id::text || '/%')
);

create index if not exists id_verification_documents_expiry_idx
on public.id_verification_documents (expires_at);

create or replace function public.set_id_verification_expiry()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.uploaded_at := now();
    new.expires_at := new.uploaded_at + interval '30 days';
    new.status := 'pending';
    new.reviewed_at := null;
  elsif new.storage_path is distinct from old.storage_path then
    if auth.role() = 'service_role' or public.is_active_admin() then
      new.uploaded_at := old.uploaded_at;
      new.expires_at := old.expires_at;
    else
      new.uploaded_at := now();
      new.expires_at := new.uploaded_at + interval '30 days';
      new.status := 'pending';
      new.reviewed_at := null;
    end if;
  elsif new.storage_path is not distinct from old.storage_path then
    new.uploaded_at := old.uploaded_at;
    new.expires_at := old.expires_at;
    if not public.is_active_admin() then
      new.status := old.status;
      new.reviewed_at := old.reviewed_at;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.set_id_verification_expiry() from public, anon, authenticated;

drop trigger if exists set_id_verification_expiry on public.id_verification_documents;
create trigger set_id_verification_expiry
before insert or update of storage_path on public.id_verification_documents
for each row execute function public.set_id_verification_expiry();

alter table public.id_verification_documents enable row level security;
grant select, insert, update on public.id_verification_documents to authenticated;

drop policy if exists "Users can read their own ID verification" on public.id_verification_documents;
create policy "Users can read their own ID verification"
on public.id_verification_documents for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_active_admin()));

drop policy if exists "Users can submit their own ID verification" on public.id_verification_documents;
create policy "Users can submit their own ID verification"
on public.id_verification_documents for insert to authenticated
with check (
  user_id = (select auth.uid())
  and status = 'pending'
  and reviewed_at is null
  and storage_path like (select auth.uid())::text || '/%'
);

drop policy if exists "Users can replace rejected or expired ID verification" on public.id_verification_documents;
create policy "Users can replace rejected or expired ID verification"
on public.id_verification_documents for update to authenticated
using (
  user_id = (select auth.uid())
  and (status = 'rejected' or (status <> 'approved' and expires_at <= now()))
)
with check (
  user_id = (select auth.uid())
  and status = 'pending'
  and reviewed_at is null
  and storage_path like (select auth.uid())::text || '/%'
);

drop policy if exists "Admins can review ID verification" on public.id_verification_documents;
create policy "Admins can review ID verification"
on public.id_verification_documents for update to authenticated
using ((select public.is_active_admin()))
with check ((select public.is_active_admin()));

drop policy if exists "Users can upload their own ID document" on storage.objects;
create policy "Users can upload their own ID document"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'id-verification'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users and admins can view ID documents" on storage.objects;
create policy "Users and admins can view ID documents"
on storage.objects for select to authenticated
using (
  bucket_id = 'id-verification'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select public.is_active_admin())
  )
);

drop policy if exists "Users and admins can delete ID documents" on storage.objects;
create policy "Users and admins can delete ID documents"
on storage.objects for delete to authenticated
using (
  bucket_id = 'id-verification'
  and (
    (
      (storage.foldername(name))[1] = (select auth.uid())::text
      and (
        not exists (
          select 1
          from public.id_verification_documents
          where storage_path = name
        )
        or exists (
          select 1
          from public.id_verification_documents
          where storage_path = name
            and (status = 'rejected' or expires_at <= now())
        )
      )
    )
    or (select public.is_active_admin())
  )
);

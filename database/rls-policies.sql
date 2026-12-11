-- Run after schema.sql.
alter table public.sessions enable row level security;
alter table public.photos enable row level security;

create policy members_read on public.sessions for select to authenticated
  using (auth.uid() in (owner, phone));

create policy members_read on public.photos for select to authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and auth.uid() in (s.owner, s.phone)));
create policy phone_insert on public.photos for insert to authenticated
  with check (status = 'uploaded' and path = session_id::text || '/' || id::text || '.jpg'
    and exists (select 1 from public.sessions s where s.id = session_id and s.phone = auth.uid() and s.expires_at > now()));
create policy owner_update on public.photos for update to authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and s.owner = auth.uid()))
  with check ((path is null or path = session_id::text || '/' || id::text || '.jpg')
    and exists (select 1 from public.sessions s where s.id = session_id and s.owner = auth.uid()));
create policy owner_delete on public.photos for delete to authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and s.owner = auth.uid()));

create policy sl_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and exists (select 1 from public.sessions s
    where s.id::text = (storage.foldername(objects.name))[1] and s.phone = auth.uid() and s.expires_at > now()));
create policy sl_read on storage.objects for select to authenticated
  using (bucket_id = 'photos' and exists (select 1 from public.sessions s
    where s.id::text = (storage.foldername(objects.name))[1] and s.owner = auth.uid()));
create policy sl_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and exists (select 1 from public.sessions s
    where s.id::text = (storage.foldername(objects.name))[1] and s.owner = auth.uid()));

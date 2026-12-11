-- Run first, in Supabase > SQL Editor.
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null,
  phone uuid,
  token_hash text not null,
  code_hash text not null,
  pair_expires_at timestamptz not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table public.photos (
  id uuid primary key,
  session_id uuid not null references public.sessions on delete cascade,
  path text,
  size bigint not null check (size > 0 and size <= 26214400),
  status text not null default 'uploaded' check (status in ('uploaded','saved','failed')),
  created_at timestamptz not null default now()
);
create index on public.sessions (token_hash);
create index on public.sessions (code_hash);
create index on public.photos (session_id, created_at);

create function public.sl_hash(t text) returns text language sql immutable as
$$ select encode(sha256(convert_to(t,'UTF8')),'hex') $$;

create function public.refresh_pairing(p_session uuid) returns json
language plpgsql security definer set search_path = public as $$
declare t text := replace(gen_random_uuid()::text,'-','');
        c text := upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
begin
  update sessions set phone = null, token_hash = sl_hash(t), code_hash = sl_hash(c),
    pair_expires_at = now() + interval '10 minutes'
  where id = p_session and owner = auth.uid() and expires_at > now();
  if not found then raise exception 'Session expired. Start a new session.'; end if;
  return json_build_object('id', p_session, 'token', t, 'code', c);
end $$;

create function public.create_session() returns json
language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into sessions (owner, token_hash, code_hash, pair_expires_at, expires_at)
  values (auth.uid(), '', '', now(), now() + interval '12 hours') returning id into s;
  return refresh_pairing(s);
end $$;

create function public.join_session(p_secret text) returns uuid
language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  if auth.uid() is null then return null; end if;
  update sessions set phone = auth.uid()
  where (token_hash = sl_hash(p_secret) or code_hash = sl_hash(p_secret))
    and expires_at > now() and owner <> auth.uid()
    and (phone = auth.uid() or (phone is null and pair_expires_at > now()))
  returning id into s;
  return s;
end $$;

revoke execute on function public.create_session(), public.refresh_pairing(uuid), public.join_session(text) from public, anon;
grant execute on function public.create_session(), public.refresh_pairing(uuid), public.join_session(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 26214400, array['image/jpeg']);
alter publication supabase_realtime add table public.photos;

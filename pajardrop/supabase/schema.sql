-- supabase/schema.sql
-- Jalankan SEKALI di Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Aman dijalankan ulang (idempotent).

-- ============ TABEL ============

create table if not exists public.files (
  id            text primary key,
  kind          text not null check (kind in ('media', 'file')),
  status        text not null default 'ok',
  display_name  text not null,
  ext           text not null default '',
  mime          text not null default 'application/octet-stream',
  size          bigint not null default 0,
  description   text not null default '',
  file_url      text not null,
  file_path     text not null,
  uploaded_at   timestamptz not null default now(),
  expires_at    timestamptz,
  downloads     bigint not null default 0
);
create index if not exists files_uploaded_at_idx on public.files (uploaded_at desc);
create index if not exists files_kind_idx on public.files (kind);

create table if not exists public.counters (
  id                     int primary key default 1 check (id = 1),
  total_uploads_ok       bigint not null default 0,
  total_uploads_fail     bigint not null default 0,
  total_downloads        bigint not null default 0,
  total_bandwidth_bytes  bigint not null default 0,
  online_since           timestamptz not null default now()
);
insert into public.counters (id) values (1) on conflict (id) do nothing;

create table if not exists public.settings (
  id                  int primary key default 1 check (id = 1),
  maintenance_mode    boolean not null default false,
  allow_media_upload  boolean not null default true,
  allow_file_upload   boolean not null default true
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.error_logs (
  id       bigint generated always as identity primary key,
  scope    text not null,
  message  text not null,
  at       timestamptz not null default now()
);

create table if not exists public.rate_limits (
  client  text not null,
  bucket  bigint not null,
  count   int not null default 0,
  primary key (client, bucket)
);

-- ============ FUNGSI ATOMIC (anti race-condition) ============

create or replace function public.hit_rate_limit(p_client text, p_bucket bigint)
returns int language plpgsql security definer set search_path = public as $$
declare c int;
begin
  insert into rate_limits (client, bucket, count) values (p_client, p_bucket, 1)
  on conflict (client, bucket) do update set count = rate_limits.count + 1
  returning count into c;
  -- bersihkan bucket lama (> 10 menit) sesekali
  if random() < 0.02 then
    delete from rate_limits where bucket < p_bucket - 10;
  end if;
  return c;
end $$;

create or replace function public.bump_upload(p_ok boolean)
returns void language sql security definer set search_path = public as $$
  update counters set
    total_uploads_ok   = total_uploads_ok   + (case when p_ok then 1 else 0 end),
    total_uploads_fail = total_uploads_fail + (case when p_ok then 0 else 1 end)
  where id = 1;
$$;

create or replace function public.register_download(p_id text, p_size bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update files set downloads = downloads + 1 where id = p_id;
  update counters set
    total_downloads = total_downloads + 1,
    total_bandwidth_bytes = total_bandwidth_bytes + coalesce(p_size, 0)
  where id = 1;
end $$;

-- ============ ROW LEVEL SECURITY ============
-- Server memakai publishable key (role anon), jadi policy harus mengizinkan
-- anon. Konsekuensinya: siapa pun yang punya publishable key bisa memanggil
-- REST API Supabase langsung. Kalau nanti mau lebih aman, pakai secret key
-- (service role) di server lalu hapus policy tulis di bawah.

alter table public.files        enable row level security;
alter table public.counters     enable row level security;
alter table public.settings     enable row level security;
alter table public.error_logs   enable row level security;
alter table public.rate_limits  enable row level security;

do $$
declare t text;
begin
  foreach t in array array['files','counters','settings','error_logs','rate_limits'] loop
    execute format('drop policy if exists "p4_anon_all" on public.%I', t);
    execute format('create policy "p4_anon_all" on public.%I for all to anon using (true) with check (true)', t);
  end loop;
end $$;

grant usage on schema public to anon;
grant select, insert, update, delete on
  public.files, public.counters, public.settings, public.error_logs, public.rate_limits
to anon;
grant usage, select on all sequences in schema public to anon;

grant execute on function public.hit_rate_limit(text, bigint) to anon;
grant execute on function public.bump_upload(boolean) to anon;
grant execute on function public.register_download(text, bigint) to anon;

-- ============ STORAGE BUCKET ============
-- Bucket publik untuk semua file upload. Batas ukuran per file mengikuti
-- pengaturan global project (Free plan: 50 MB; naikkan di Dashboard ->
-- Storage -> Settings, perlu plan Pro untuk di atas 50 MB).

insert into storage.buckets (id, name, public)
values ('pajardrop', 'pajardrop', true)
on conflict (id) do update set public = true;

drop policy if exists "p4_storage_read"   on storage.objects;
drop policy if exists "p4_storage_insert" on storage.objects;
drop policy if exists "p4_storage_update" on storage.objects;
drop policy if exists "p4_storage_delete" on storage.objects;

create policy "p4_storage_read"   on storage.objects for select to anon using (bucket_id = 'pajardrop');
create policy "p4_storage_insert" on storage.objects for insert to anon with check (bucket_id = 'pajardrop');
create policy "p4_storage_update" on storage.objects for update to anon using (bucket_id = 'pajardrop');
create policy "p4_storage_delete" on storage.objects for delete to anon using (bucket_id = 'pajardrop');

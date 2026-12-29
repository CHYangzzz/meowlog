-- 用于多设备 / 家人实时云同步的 Supabase 数据表（带家庭口令 RLS 隔离）
-- 在 Supabase SQL Editor 中粘贴运行即可

create table if not exists public.meowlog_state (
  sync_key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.meowlog_state enable row level security;

drop policy if exists "Allow anon read/write by sync_key" on public.meowlog_state;
drop policy if exists "Allow access only with matching x-family-key header" on public.meowlog_state;

create policy "Allow access only with matching x-family-key header"
  on public.meowlog_state
  for all
  using (
    sync_key = coalesce(current_setting('request.headers', true)::json->>'x-family-key', '')
  )
  with check (
    sync_key = coalesce(current_setting('request.headers', true)::json->>'x-family-key', '')
  );

-- 成长相册云存储桶（用于高清照片、实况图视频与成长视频）
insert into storage.buckets (id, name, public)
values ('cat-moments', 'cat-moments', true)
on conflict (id) do nothing;

drop policy if exists "Allow public read cat-moments" on storage.objects;
drop policy if exists "Allow anon upload cat-moments" on storage.objects;

create policy "Allow public read cat-moments"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'cat-moments');

create policy "Allow anon upload cat-moments"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'cat-moments');

drop policy if exists "Allow anon delete cat-moments" on storage.objects;

create policy "Allow anon delete cat-moments"
  on storage.objects for delete
  to anon, authenticated
  using (bucket_id = 'cat-moments');

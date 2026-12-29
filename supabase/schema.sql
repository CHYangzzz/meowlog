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

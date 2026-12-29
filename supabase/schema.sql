-- 可选：用于多设备 / 家人实时云同步的 Supabase 数据表
-- 在 Supabase SQL Editor 中粘贴运行即可

create table if not exists public.meowlog_state (
  sync_key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- 个人/家庭私有场景：如开启 RLS，请按需添加鉴权策略
-- 若仅个人内测快速接入，可先关闭 RLS 或使用自定义 sync_key 口令
alter table public.meowlog_state enable row level security;

create policy "Allow anon read/write by sync_key"
  on public.meowlog_state
  for all
  using (true)
  with check (true);

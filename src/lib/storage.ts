import { AppState, CatProfile, CatRecord, RecordTypeDefinition, SyncConfig } from '../types';
import { createInitialState } from './defaults';

const STORAGE_KEY = 'meowlog_state_v1';
const MEMBER_NAME_KEY = 'meowlog_member_name_v1';
const SEEN_VERSION_KEY = 'meowlog_seen_version_v1';

export function loadMemberName(): string {
  try {
    return localStorage.getItem(MEMBER_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function saveMemberName(name: string): void {
  try {
    localStorage.setItem(MEMBER_NAME_KEY, name.trim());
  } catch {
    // ignore
  }
}

export function loadSeenVersion(): string | null {
  try {
    return localStorage.getItem(SEEN_VERSION_KEY);
  } catch {
    return null;
  }
}

export function saveSeenVersion(version: string): void {
  try {
    localStorage.setItem(SEEN_VERSION_KEY, version);
  } catch {
    // ignore
  }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
    const envSyncKey = (import.meta.env.VITE_FAMILY_SYNC_KEY as string | undefined) || 'yangwangwang-family';
    const envSyncConfig: SyncConfig | undefined =
      envUrl && envKey
        ? { supabaseUrl: envUrl, supabaseAnonKey: envKey, syncKey: envSyncKey, autoSync: true }
        : undefined;

    if (!raw) {
      const init = createInitialState();
      return envSyncConfig ? { ...init, syncConfig: envSyncConfig } : init;
    }
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || !Array.isArray(parsed.cats) || !Array.isArray(parsed.recordTypes)) {
      return createInitialState();
    }
    return {
      ...createInitialState(),
      ...parsed,
      deletedRecordIds: parsed.deletedRecordIds ?? [],
      enabledPlugins: parsed.enabledPlugins ?? ['water-goal-ring', 'food-leaderboard'],
      syncConfig: parsed.syncConfig ?? envSyncConfig,
    };
  } catch {
    return createInitialState();
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Failed to save localStorage state:', err);
  }
}

export function exportStateJson(state: AppState): string {
  const { syncConfig: _omit, ...portable } = state;
  return JSON.stringify(portable, null, 2);
}

export function parseImportedState(raw: string): AppState {
  const parsed = JSON.parse(raw) as AppState;
  if (!parsed || !Array.isArray(parsed.cats) || !Array.isArray(parsed.recordTypes) || !Array.isArray(parsed.records)) {
    throw new Error('JSON 格式不正确：缺少 cats / recordTypes / records 字段');
  }
  return {
    ...createInitialState(),
    ...parsed,
    deletedRecordIds: parsed.deletedRecordIds ?? [],
  };
}

/** 生成一键家人邀请链接（通过 URL hash 传递配置，不会上传到服务器日志） */
export function buildFamilyInviteUrl(config: SyncConfig): string {
  const payload = JSON.stringify({
    u: config.supabaseUrl.trim(),
    k: config.supabaseAnonKey.trim(),
    s: config.syncKey.trim(),
  });
  const encoded = btoa(unescape(encodeURIComponent(payload)));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#family=${encoded}`;
}

/** 检测并消费 URL 中的家人邀请链接 */
export function consumeFamilyInviteFromUrl(): SyncConfig | null {
  try {
    const hash = window.location.hash || '';
    const match = hash.match(/family=([^&]+)/);
    if (!match) return null;
    const decoded = decodeURIComponent(escape(atob(match[1])));
    const parsed = JSON.parse(decoded) as { u?: string; k?: string; s?: string };
    if (!parsed.u || !parsed.k || !parsed.s) return null;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return {
      supabaseUrl: parsed.u,
      supabaseAnonKey: parsed.k,
      syncKey: parsed.s,
      autoSync: true,
    };
  } catch {
    return null;
  }
}

/** 无冲突合并两份家庭状态（按 ID 合并，避免家人同时打卡互相覆盖） */
export function mergeAppStates(local: AppState, remote: AppState): AppState {
  const deletedSet = new Set<string>([
    ...(local.deletedRecordIds ?? []),
    ...(remote.deletedRecordIds ?? []),
  ]);

  // 1. 合并小猫档案（优先保留本地编辑，并补入远端新增小猫）
  const catMap = new Map<string, CatProfile>();
  for (const c of remote.cats) catMap.set(c.id, c);
  for (const c of local.cats) catMap.set(c.id, c);
  const cats = Array.from(catMap.values());

  // 2. 合并记录类型（保留双方自定义模块）
  const typeMap = new Map<string, RecordTypeDefinition>();
  for (const t of remote.recordTypes) typeMap.set(t.id, t);
  for (const t of local.recordTypes) typeMap.set(t.id, t);
  const recordTypes = Array.from(typeMap.values());

  // 3. 合并事件记录（按 updatedAt / timestamp 取最新，排除已删除 ID）
  const recMap = new Map<string, CatRecord>();
  const upsertRec = (r: CatRecord) => {
    if (deletedSet.has(r.id)) return;
    const prev = recMap.get(r.id);
    if (!prev) {
      recMap.set(r.id, r);
      return;
    }
    const prevTime = new Date(prev.updatedAt ?? prev.timestamp).getTime();
    const nextTime = new Date(r.updatedAt ?? r.timestamp).getTime();
    if (nextTime >= prevTime) recMap.set(r.id, r);
  };
  for (const r of remote.records) upsertRec(r);
  for (const r of local.records) upsertRec(r);

  const records = Array.from(recMap.values()).sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  const activeCatId = cats.some((c) => c.id === local.activeCatId)
    ? local.activeCatId
    : cats[0]?.id ?? local.activeCatId;

  return {
    ...local,
    activeCatId,
    cats,
    recordTypes,
    records,
    deletedRecordIds: Array.from(deletedSet).slice(-500),
  };
}

/** 可选 Supabase REST 云同步（免安装额外 SDK，开箱可用） */
export async function pushToSupabase(state: AppState, config: SyncConfig): Promise<void> {
  const base = config.supabaseUrl.replace(/\/+$/, '');
  const { syncConfig: _omit, ...payloadData } = state;
  const res = await fetch(`${base}/rest/v1/meowlog_state?on_conflict=sync_key`, {
    method: 'POST',
    headers: {
      apikey: config.supabaseAnonKey,
      Authorization: `Bearer ${config.supabaseAnonKey}`,
      'x-family-key': config.syncKey,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({
      sync_key: config.syncKey,
      data: payloadData,
      updated_at: new Date().toISOString(),
    }),
  });
  if (!res.ok) {
    throw new Error(`云端上传失败 (${res.status})：请检查 URL、Anon Key 及数据表 schema.sql`);
  }
}

export async function pullFromSupabase(config: SyncConfig): Promise<AppState | null> {
  const base = config.supabaseUrl.replace(/\/+$/, '');
  const url = `${base}/rest/v1/meowlog_state?sync_key=eq.${encodeURIComponent(config.syncKey)}&select=data,updated_at`;
  const res = await fetch(url, {
    headers: {
      apikey: config.supabaseAnonKey,
      Authorization: `Bearer ${config.supabaseAnonKey}`,
      'x-family-key': config.syncKey,
    },
  });
  if (!res.ok) {
    throw new Error(`云端拉取失败 (${res.status})`);
  }
  const rows = (await res.json()) as Array<{ data: AppState; updated_at: string }>;
  if (!rows.length || !rows[0].data) return null;
  return {
    ...rows[0].data,
    deletedRecordIds: rows[0].data.deletedRecordIds ?? [],
    syncConfig: {
      ...config,
      lastSyncedAt: new Date().toISOString(),
    },
  };
}

/** 双向安全同步：先拉取 -> 按条合并 -> 上传合并结果 */
export async function syncWithSupabase(
  local: AppState,
  config: SyncConfig
): Promise<AppState> {
  const remote = await pullFromSupabase(config);
  const merged = remote ? mergeAppStates(local, remote) : local;
  await pushToSupabase(merged, config);
  return {
    ...merged,
    syncConfig: {
      ...config,
      autoSync: config.autoSync ?? true,
      lastSyncedAt: new Date().toISOString(),
    },
  };
}

import { AppState, SyncConfig } from '../types';
import { createInitialState } from './defaults';

const STORAGE_KEY = 'meowlog_state_v1';

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || !Array.isArray(parsed.cats) || !Array.isArray(parsed.recordTypes)) {
      return createInitialState();
    }
    return {
      ...createInitialState(),
      ...parsed,
      enabledPlugins: parsed.enabledPlugins ?? ['water-goal-ring', 'food-leaderboard'],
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
    },
  });
  if (!res.ok) {
    throw new Error(`云端拉取失败 (${res.status})`);
  }
  const rows = (await res.json()) as Array<{ data: AppState; updated_at: string }>;
  if (!rows.length || !rows[0].data) return null;
  return {
    ...rows[0].data,
    syncConfig: {
      ...config,
      lastSyncedAt: new Date().toISOString(),
    },
  };
}

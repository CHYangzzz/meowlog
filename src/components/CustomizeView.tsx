import React, { useRef, useState } from 'react';
import {
  Cloud,
  Download,
  Pencil,
  Plus,
  Puzzle,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppState, RecordTypeDefinition, SyncConfig } from '../types';
import { COLOR_STYLES } from '../lib/defaults';
import {
  exportStateJson,
  parseImportedState,
  pullFromSupabase,
  pushToSupabase,
} from '../lib/storage';
import { PLUGIN_REGISTRY } from '../plugins/registry';

interface CustomizeViewProps {
  state: AppState;
  onCreateType: () => void;
  onEditType: (type: RecordTypeDefinition) => void;
  onToggleTypeEnabled: (typeId: string) => void;
  onDeleteType: (typeId: string) => void;
  onTogglePlugin: (pluginId: string) => void;
  onImportState: (next: AppState) => void;
  onResetDemo: () => void;
  onUpdateSyncConfig: (config: SyncConfig) => void;
}

export const CustomizeView: React.FC<CustomizeViewProps> = ({
  state,
  onCreateType,
  onEditType,
  onToggleTypeEnabled,
  onDeleteType,
  onTogglePlugin,
  onImportState,
  onResetDemo,
  onUpdateSyncConfig,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showCloud, setShowCloud] = useState(false);
  const [supabaseUrl, setSupabaseUrl] = useState(state.syncConfig?.supabaseUrl ?? '');
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(state.syncConfig?.supabaseAnonKey ?? '');
  const [syncKey, setSyncKey] = useState(state.syncConfig?.syncKey ?? 'my-cat-family');
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);

  const handleExport = () => {
    const json = exportStateJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meowlog-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseImportedState(String(reader.result));
        onImportState(parsed);
        alert('备份导入成功！');
      } catch (err) {
        alert(err instanceof Error ? err.message : '导入失败');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const saveCloudConfig = (): SyncConfig | null => {
    if (!supabaseUrl.trim() || !supabaseAnonKey.trim() || !syncKey.trim()) {
      setSyncMsg('请先填写 Supabase URL、Anon Key 和同步口令');
      return null;
    }
    const cfg: SyncConfig = {
      supabaseUrl: supabaseUrl.trim(),
      supabaseAnonKey: supabaseAnonKey.trim(),
      syncKey: syncKey.trim(),
      lastSyncedAt: state.syncConfig?.lastSyncedAt,
    };
    onUpdateSyncConfig(cfg);
    return cfg;
  };

  const handleCloudPush = async () => {
    const cfg = saveCloudConfig();
    if (!cfg) return;
    setSyncBusy(true);
    setSyncMsg(null);
    try {
      await pushToSupabase(state, cfg);
      onUpdateSyncConfig({ ...cfg, lastSyncedAt: new Date().toISOString() });
      setSyncMsg('已成功上传到 Supabase 云端！');
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : '上传失败');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCloudPull = async () => {
    const cfg = saveCloudConfig();
    if (!cfg) return;
    setSyncBusy(true);
    setSyncMsg(null);
    try {
      const remote = await pullFromSupabase(cfg);
      if (!remote) {
        setSyncMsg('云端暂无该口令对应的数据');
      } else {
        onImportState(remote);
        setSyncMsg('已从云端拉取最新记录！');
      }
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : '拉取失败');
    } finally {
      setSyncBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* 1. 自定义记录项管理 */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-stone-800">记录模块定制</h3>
            <p className="text-[11px] text-stone-400">
              随时新建或修改任意记录字段与提醒周期，免写代码
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateType}
            className="flex items-center gap-1 rounded-2xl bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新建模块</span>
          </button>
        </div>

        <div className="space-y-2">
          {state.recordTypes.map((type) => {
            const theme = COLOR_STYLES[type.color] ?? COLOR_STYLES.orange;
            return (
              <div
                key={type.id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-stone-50 px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg ${theme.soft}`}
                  >
                    {type.emoji}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-stone-800 truncate">
                        {type.name}
                      </span>
                      {!type.builtin && (
                        <span className="rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700">
                          自定义
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-stone-400 truncate">
                      {type.fields.length} 个字段
                      {type.cycleDays ? ` · 每 ${type.cycleDays} 天提醒` : ''}
                      {type.showInQuickBar ? ' · 首页快捷' : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEditType(type)}
                    className="rounded-xl p-1.5 text-stone-500 hover:bg-white"
                    title="编辑字段"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {!type.builtin && (
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`删除自定义模块「${type.name}」？`)) {
                          onDeleteType(type.id);
                        }
                      }}
                      className="rounded-xl p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-500"
                      title="删除"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleTypeEnabled(type.id)}
                    className={`ml-1 inline-flex h-5 w-9 items-center rounded-full p-0.5 transition ${
                      type.enabled ? 'bg-orange-500 justify-end' : 'bg-stone-300 justify-start'
                    }`}
                    title={type.enabled ? '已启用' : '已隐藏'}
                  >
                    <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. 代码级插件开关 */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
        <div className="flex items-center gap-1.5 mb-2">
          <Puzzle className="h-4 w-4 text-violet-500" />
          <h3 className="text-sm font-bold text-stone-800">扩展插件 (src/plugins)</h3>
        </div>
        <p className="text-[11px] text-stone-400 mb-3">
          深度定制功能只需在 <code className="rounded bg-stone-100 px-1">src/plugins/registry.tsx</code> 添加新插件即可热插拔
        </p>
        <div className="space-y-2">
          {PLUGIN_REGISTRY.map((plugin) => {
            const enabled = state.enabledPlugins.includes(plugin.id);
            return (
              <div
                key={plugin.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-stone-50 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-stone-800">{plugin.name}</div>
                  <div className="text-[11px] text-stone-500">{plugin.description}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onTogglePlugin(plugin.id)}
                  className={`shrink-0 inline-flex h-5 w-9 items-center rounded-full p-0.5 transition ${
                    enabled ? 'bg-violet-500 justify-end' : 'bg-stone-300 justify-start'
                  }`}
                >
                  <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. 可选 Supabase 多端云同步 */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
        <button
          type="button"
          onClick={() => setShowCloud((v) => !v)}
          className="flex w-full items-center justify-between"
        >
          <div className="flex items-center gap-2 text-left">
            <Cloud className="h-4 w-4 text-sky-500" />
            <div>
              <h3 className="text-sm font-bold text-stone-800">多端云同步（Supabase · 可选）</h3>
              <p className="text-[11px] text-stone-400">
                默认全本地存储；填写 Supabase 后支持多手机/家人同步
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-sky-600">{showCloud ? '收起' : '配置'}</span>
        </button>

        {showCloud && (
          <div className="mt-3 space-y-2.5 border-t border-stone-100 pt-3">
            <input
              type="url"
              value={supabaseUrl}
              onChange={(e) => setSupabaseUrl(e.target.value)}
              placeholder="Supabase Project URL (https://xxx.supabase.co)"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs outline-none focus:border-sky-400 focus:bg-white"
            />
            <input
              type="password"
              value={supabaseAnonKey}
              onChange={(e) => setSupabaseAnonKey(e.target.value)}
              placeholder="Supabase Anon Public Key"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs outline-none focus:border-sky-400 focus:bg-white"
            />
            <input
              type="text"
              value={syncKey}
              onChange={(e) => setSyncKey(e.target.value)}
              placeholder="家庭同步口令（例如 niangao-2026）"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs outline-none focus:border-sky-400 focus:bg-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={syncBusy}
                onClick={handleCloudPush}
                className="rounded-xl bg-sky-500 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                上传到云端
              </button>
              <button
                type="button"
                disabled={syncBusy}
                onClick={handleCloudPull}
                className="rounded-xl border border-sky-200 bg-sky-50 py-2 text-xs font-semibold text-sky-700 disabled:opacity-50"
              >
                从云端拉取
              </button>
            </div>
            {syncMsg && <p className="text-xs text-stone-600">{syncMsg}</p>}
          </div>
        )}
      </div>

      {/* 4. 数据备份与导入 */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
        <h3 className="text-sm font-bold text-stone-800 mb-3">数据备份与恢复</h3>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="flex flex-col items-center gap-1 rounded-2xl bg-stone-50 py-3 text-xs font-semibold text-stone-700 active:scale-95"
          >
            <Download className="h-4 w-4 text-stone-500" />
            <span>导出 JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center gap-1 rounded-2xl bg-stone-50 py-3 text-xs font-semibold text-stone-700 active:scale-95"
          >
            <Upload className="h-4 w-4 text-stone-500" />
            <span>导入恢复</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirm('恢复为初始示例数据？当前本地记录将被覆盖。')) onResetDemo();
            }}
            className="flex flex-col items-center gap-1 rounded-2xl bg-rose-50 py-3 text-xs font-semibold text-rose-600 active:scale-95"
          >
            <RotateCcw className="h-4 w-4" />
            <span>重置示例</span>
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          onChange={handleImportFile}
          className="hidden"
        />
      </div>
    </div>
  );
};

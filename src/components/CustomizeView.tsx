import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Cloud,
  Download,
  Pencil,
  Plus,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { AppState, FoodProduct, RecordTypeDefinition, SyncConfig } from '../types';
import { COLOR_STYLES } from '../lib/defaults';
import { APP_VERSION } from '../lib/changelog';
import {
  buildFamilyInviteUrl,
  exportStateJson,
  parseImportedState,
  syncWithSupabase,
} from '../lib/storage';
import { PLUGIN_REGISTRY } from '../plugins/registry';

interface CustomizeViewProps {
  state: AppState;
  memberName: string;
  notificationPermission: NotificationPermission | 'unsupported';
  onChangeMemberName: (name: string) => void;
  onRequestNotification: () => void;
  onOpenChangelog: () => void;
  onCreateFood: () => void;
  onEditFood: (food: FoodProduct) => void;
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
  memberName,
  notificationPermission,
  onChangeMemberName,
  onRequestNotification,
  onOpenChangelog,
  onCreateFood,
  onEditFood,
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
  const [showCloud, setShowCloud] = useState(Boolean(state.syncConfig?.supabaseUrl));
  const [supabaseUrl, setSupabaseUrl] = useState(state.syncConfig?.supabaseUrl ?? '');
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(state.syncConfig?.supabaseAnonKey ?? '');
  const [syncKey, setSyncKey] = useState(state.syncConfig?.syncKey ?? 'yangwangwang-family');
  const [autoSync, setAutoSync] = useState(state.syncConfig?.autoSync ?? true);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);

  useEffect(() => {
    if (state.syncConfig?.supabaseUrl) setSupabaseUrl(state.syncConfig.supabaseUrl);
    if (state.syncConfig?.supabaseAnonKey) setSupabaseAnonKey(state.syncConfig.supabaseAnonKey);
    if (state.syncConfig?.syncKey) setSyncKey(state.syncConfig.syncKey);
    if (state.syncConfig?.autoSync !== undefined) setAutoSync(state.syncConfig.autoSync);
  }, [state.syncConfig]);

  const handleExport = () => {
    const json = exportStateJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yangwangwang-cat-backup-${new Date().toISOString().slice(0, 10)}.json`;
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
      setSyncMsg('请先填写 Supabase URL、Anon Key 和家庭口令');
      return null;
    }
    const cfg: SyncConfig = {
      supabaseUrl: supabaseUrl.trim(),
      supabaseAnonKey: supabaseAnonKey.trim(),
      syncKey: syncKey.trim(),
      autoSync,
      lastSyncedAt: state.syncConfig?.lastSyncedAt,
    };
    onUpdateSyncConfig(cfg);
    return cfg;
  };

  const handleBidirectionalSync = async () => {
    const cfg = saveCloudConfig();
    if (!cfg) return;
    setSyncBusy(true);
    setSyncMsg(null);
    try {
      const merged = await syncWithSupabase(state, cfg);
      onImportState(merged);
      setSyncMsg('双向智能合并同步成功！你和家人的记录已自动对齐。');
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : '同步失败');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCopyInviteLink = async () => {
    const cfg = saveCloudConfig();
    if (!cfg) return;
    const url = buildFamilyInviteUrl(cfg);
    try {
      await navigator.clipboard.writeText(url);
      setInviteCopied(true);
      setSyncMsg('已复制家人邀请链接！发给家人点开即可自动接入同一个家庭账本。');
      setTimeout(() => setInviteCopied(false), 2500);
    } catch {
      prompt('复制下方链接发给家人即可一键加入：', url);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* 0. 家庭协作身份 & 邀请 */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-orange-500" />
            <div>
              <h3 className="text-sm font-bold text-stone-800">家人协作设置</h3>
              <p className="text-[11px] text-stone-400">
                设置你的称呼，打卡时自动标记是谁喂的粮、换的水
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={memberName}
            onChange={(e) => onChangeMemberName(e.target.value)}
            placeholder="你的称呼（如：旺旺、妈妈、爸爸）"
            className="flex-1 rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm text-stone-800 outline-none focus:border-orange-400 focus:bg-white"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowCloud((v) => !v)}
          className="flex w-full items-center justify-between rounded-2xl bg-sky-50/80 border border-sky-100 px-3.5 py-2.5 text-left"
        >
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-sky-500" />
            <div>
              <div className="text-xs font-bold text-stone-800">
                {state.syncConfig?.supabaseUrl ? '家庭云同步已配置' : '配置家庭多端自动同步（Supabase）'}
              </div>
              <div className="text-[11px] text-stone-500">
                {state.syncConfig?.lastSyncedAt
                  ? `上次同步：${new Date(state.syncConfig.lastSyncedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
                  : '一人配好后生成邀请链接，家人点一下直接共享记录'}
              </div>
            </div>
          </div>
          <span className="text-xs font-semibold text-sky-600">{showCloud ? '收起' : '展开'}</span>
        </button>

        {showCloud && (
          <div className="space-y-2.5 border-t border-stone-100 pt-3">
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
              placeholder="家庭口令（同一口令的家人共享数据）"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs outline-none focus:border-sky-400 focus:bg-white"
            />
            <button
              type="button"
              onClick={() => {
                const nextAuto = !autoSync;
                setAutoSync(nextAuto);
                if (supabaseUrl.trim() && supabaseAnonKey.trim() && syncKey.trim()) {
                  onUpdateSyncConfig({
                    supabaseUrl: supabaseUrl.trim(),
                    supabaseAnonKey: supabaseAnonKey.trim(),
                    syncKey: syncKey.trim(),
                    autoSync: nextAuto,
                    lastSyncedAt: state.syncConfig?.lastSyncedAt,
                  });
                }
              }}
              className="flex w-full items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-xs font-medium text-stone-700"
            >
              <span>打开 App & 每次打卡自动同步</span>
              <span
                className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition ${
                  autoSync ? 'bg-sky-500 justify-end' : 'bg-stone-300 justify-start'
                }`}
              >
                <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
              </span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={syncBusy}
                onClick={handleBidirectionalSync}
                className="flex items-center justify-center gap-1 rounded-xl bg-sky-500 py-2 text-xs font-semibold text-white disabled:opacity-50 active:scale-95"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                <span>立即合并同步</span>
              </button>
              <button
                type="button"
                onClick={handleCopyInviteLink}
                className="flex items-center justify-center gap-1 rounded-xl border border-sky-200 bg-sky-50 py-2 text-xs font-semibold text-sky-700 active:scale-95"
              >
                {inviteCopied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Share2 className="h-3.5 w-3.5" />}
                <span>{inviteCopied ? '已复制链接' : '复制家人邀请链接'}</span>
              </button>
            </div>
            {syncMsg && <p className="text-xs text-stone-600">{syncMsg}</p>}
          </div>
        )}
      </div>

      {/* 0.5 更新公告 & 系统通知 & 图标定制 */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-500" />
            <div>
              <h3 className="text-sm font-bold text-stone-800">更新公告与通知 (v{APP_VERSION})</h3>
              <p className="text-[11px] text-stone-400">
                上线新功能时自动向你和家人弹出更新公告
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const url = new URL(window.location.href);
                url.searchParams.set('v', Date.now().toString(36));
                window.location.replace(url.toString());
              }}
              className="rounded-xl bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-orange-600 active:scale-95"
            >
              检查更新
            </button>
            <button
              type="button"
              onClick={onOpenChangelog}
              className="rounded-xl bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-700 active:scale-95"
            >
              查看公告
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-stone-50 px-3 py-2.5">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-sky-500" />
            <div>
              <div className="text-xs font-semibold text-stone-800">系统通知提醒</div>
              <div className="text-[11px] text-stone-400">
                {notificationPermission === 'granted'
                  ? '已开启 · 新版本与到期提醒可发送系统通知'
                  : notificationPermission === 'denied'
                  ? '已被系统拦截 · 请在 iPhone 设置 → 通知里开启'
                  : notificationPermission === 'unsupported'
                  ? '请先添加到 iPhone 主屏幕后再开启通知'
                  : '点右侧开启更新公告与周期提醒通知'}
              </div>
            </div>
          </div>
          {notificationPermission === 'default' && (
            <button
              type="button"
              onClick={onRequestNotification}
              className="shrink-0 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white active:scale-95"
            >
              开启
            </button>
          )}
          {notificationPermission === 'granted' && (
            <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              已开启
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 rounded-2xl bg-orange-50/60 border border-orange-100 px-3 py-2.5">
          <img
            src="./apple-touch-icon.png"
            alt="App 图标"
            className="h-11 w-11 rounded-xl shadow-xs shrink-0"
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-stone-800">自定义桌面 App 图标</div>
            <div className="text-[11px] text-stone-500">
              把你家小猫照片替换 <code className="rounded bg-white px-1">public/apple-touch-icon.png</code> 即可换图标
            </div>
          </div>
        </div>
      </div>

      {/* 0.8 罐头 / 猫粮 / 冻干食品库（支持拍照识别成分表与含水量） */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-stone-800">🥫 猫粮 / 罐头 / 冻干食品库</h3>
            <p className="text-[11px] text-stone-400">
              录入常用罐头、猫粮与冻干的含水量，喂食时自动把食物含水计入每日饮水
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateFood}
            className="flex shrink-0 items-center gap-1 rounded-2xl bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新增食品</span>
          </button>
        </div>

        {(state.foodCatalog ?? []).length === 0 ? (
          <p className="rounded-2xl bg-stone-50 py-4 text-center text-xs text-stone-400">
            还没有录入食品，点右上角「新增食品」添加常用罐头或猫粮吧 🥫
          </p>
        ) : (
          <div className="space-y-2">
            {(state.foodCatalog ?? []).map((food) => (
              <div
                key={food.id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-stone-50 px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {food.labelPhotoUrl ? (
                    <img
                      src={food.labelPhotoUrl}
                      alt={food.name}
                      className="h-10 w-10 shrink-0 rounded-xl object-cover border border-stone-200"
                    />
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-lg">
                      🥫
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-stone-800 truncate">
                        {food.name}
                      </span>
                      <span className="shrink-0 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                        💧 {food.moisturePct}%
                      </span>
                    </div>
                    <div className="text-[11px] text-stone-400 truncate">
                      {food.category}
                      {food.proteinPct !== undefined ? ` · 蛋白 ${food.proteinPct}%` : ''}
                      {food.fatPct !== undefined ? ` · 脂肪 ${food.fatPct}%` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onEditFood(food)}
                  className="shrink-0 rounded-xl p-1.5 text-stone-500 hover:bg-white"
                  title="编辑食品"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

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

      {/* 3. 数据备份与导入 */}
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

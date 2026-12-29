import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Camera,
  Clock,
  Cloud,
  Home,
  Plus,
  RefreshCw,
  Settings2,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  AppState,
  CatProfile,
  CatRecord,
  FoodProduct,
  GrowthMoment,
  RecordTypeDefinition,
  SyncConfig,
} from './types';
import { createInitialState } from './lib/defaults';
import { APP_VERSION, CHANGELOG, hasUnseenUpdate } from './lib/changelog';
import { getCatAgeLabel } from './lib/helpers';
import { getLatestWeightKg } from './lib/hydration';
import {
  consumeFamilyInviteFromUrl,
  loadMemberName,
  loadSeenVersion,
  loadState,
  saveMemberName,
  saveSeenVersion,
  saveState,
  syncWithSupabase,
} from './lib/storage';
import { deleteCloudMediaUrls } from './lib/mediaStorage';
import { HomeView } from './components/HomeView';
import { TimelineView } from './components/TimelineView';
import { MomentsView } from './components/MomentsView';
import { StatsView } from './components/StatsView';
import { CustomizeView } from './components/CustomizeView';
import { RecordModal } from './components/RecordModal';
import { CatProfileModal } from './components/CatProfileModal';
import { CustomTypeModal } from './components/CustomTypeModal';
import { FoodCatalogModal } from './components/FoodCatalogModal';
import { ChangelogModal } from './components/ChangelogModal';
import { GenderIcon } from './components/GenderIcon';

type TabKey = 'home' | 'timeline' | 'moments' | 'stats' | 'customize';

function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export function App() {
  const [state, setState] = useState<AppState>(() => {
    const base = loadState();
    const invite = consumeFamilyInviteFromUrl();
    if (invite) {
      return { ...base, syncConfig: invite };
    }
    return base;
  });
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [memberName, setMemberName] = useState<string>(() => loadMemberName());

  const [recordModalType, setRecordModalType] = useState<RecordTypeDefinition | null>(null);
  const [editingRecord, setEditingRecord] = useState<CatRecord | null>(null);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CatProfile | null>(null);

  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<RecordTypeDefinition | null>(null);

  const [foodModalOpen, setFoodModalOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodProduct | null>(null);

  const [changelogOpen, setChangelogOpen] = useState<boolean>(() =>
    hasUnseenUpdate(loadSeenVersion())
  );
  const [isFirstSeenRelease, setIsFirstSeenRelease] = useState<boolean>(() =>
    hasUnseenUpdate(loadSeenVersion())
  );
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );

  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'ok' | 'error'>('idle');
  const stateRef = useRef(state);
  const syncingRef = useRef(false);
  const localDirtyRef = useRef(false);

  stateRef.current = state;

  useEffect(() => {
    saveState(state);
  }, [state]);

  // 如果检测到新版本且已授予通知权限，推送一条本地更新通知
  useEffect(() => {
    if (isFirstSeenRelease && notifPerm === 'granted' && 'Notification' in window) {
      try {
        new Notification(`杨旺旺の喵 已更新至 v${APP_VERSION}`, {
          body: CHANGELOG[0]?.title ?? '点击查看最新功能说明',
          icon: './apple-touch-icon.png',
        });
      } catch {
        // ignore iOS foreground notification constraints
      }
    }
  }, [isFirstSeenRelease, notifPerm]);

  const handleCloseChangelog = () => {
    saveSeenVersion(APP_VERSION);
    setChangelogOpen(false);
    setIsFirstSeenRelease(false);
  };

  const handleRequestNotification = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPerm('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotifPerm(result);
      if (result === 'granted') {
        new Notification('杨旺旺の喵 · 通知已开启', {
          body: '之后发布新版本更新公告或提醒时将第一时间通知你 🐾',
          icon: './apple-touch-icon.png',
        });
      }
    } catch {
      setNotifPerm(getNotificationPermission());
    }
  };

  const handleChangeMemberName = (name: string) => {
    setMemberName(name);
    saveMemberName(name);
  };

  const runCloudSync = useCallback(async () => {
    const current = stateRef.current;
    const cfg = current.syncConfig;
    if (!cfg?.supabaseUrl || !cfg?.supabaseAnonKey || !cfg?.syncKey) return;
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncState('syncing');
    try {
      const merged = await syncWithSupabase(current, cfg);
      localDirtyRef.current = false;
      setState(merged);
      setSyncState('ok');
    } catch {
      setSyncState('error');
    } finally {
      syncingRef.current = false;
    }
  }, []);

  // 启动、切回前台、以及每 15 秒自动同步家庭数据
  useEffect(() => {
    const cfg = state.syncConfig;
    if (!cfg?.supabaseUrl || cfg.autoSync === false) return;

    runCloudSync();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        runCloudSync();
      }
    }, 15000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') runCloudSync();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [
    state.syncConfig?.supabaseUrl,
    state.syncConfig?.supabaseAnonKey,
    state.syncConfig?.syncKey,
    state.syncConfig?.autoSync,
    runCloudSync,
  ]);

  // 本地增删改后自动防抖上传合并
  useEffect(() => {
    const cfg = state.syncConfig;
    if (!localDirtyRef.current || !cfg?.supabaseUrl || cfg.autoSync === false) return;
    const t = window.setTimeout(() => {
      runCloudSync();
    }, 900);
    return () => window.clearTimeout(t);
  }, [
    state.records,
    state.cats,
    state.recordTypes,
    state.moments,
    state.foodCatalog,
    state.deletedRecordIds,
    state.deletedCatIds,
    state.deletedTypeIds,
    state.deletedMomentIds,
    state.deletedFoodIds,
    state.syncConfig,
    runCloudSync,
  ]);

  const activeCat =
    state.cats.find((c) => c.id === state.activeCatId) ?? state.cats[0];

  const activeCatRecords = state.records.filter((r) => r.catId === activeCat?.id);
  const activeCatMoments = (state.moments ?? []).filter((m) => m.catId === activeCat?.id);
  const foodCatalog = state.foodCatalog ?? [];
  const latestWeightKg = getLatestWeightKg(activeCatRecords);

  const handleSaveRecord = (data: {
    typeId: string;
    timestamp: string;
    payload: Record<string, string | number | boolean>;
    note?: string;
    photoDataUrl?: string;
    existingId?: string;
  }) => {
    localDirtyRef.current = true;
    const nowIso = new Date().toISOString();
    const author = memberName.trim() || undefined;
    setState((prev) => {
      if (data.existingId) {
        return {
          ...prev,
          records: prev.records.map((r) =>
            r.id === data.existingId
              ? {
                  ...r,
                  timestamp: data.timestamp,
                  payload: data.payload,
                  note: data.note,
                  photoDataUrl: data.photoDataUrl,
                  createdBy: r.createdBy ?? author,
                  updatedAt: nowIso,
                }
              : r
          ),
        };
      }
      const next: CatRecord = {
        id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        catId: activeCat.id,
        typeId: data.typeId,
        timestamp: data.timestamp,
        payload: data.payload,
        note: data.note,
        photoDataUrl: data.photoDataUrl,
        createdBy: author,
        updatedAt: nowIso,
      };
      return {
        ...prev,
        isSeed: false,
        records: [next, ...prev.records],
      };
    });
  };

  const handleQuickAdd = (
    typeId: string,
    payload: Record<string, string | number | boolean>,
    note?: string
  ) => {
    handleSaveRecord({
      typeId,
      timestamp: new Date().toISOString(),
      payload,
      note,
    });
  };

  const handleAddParsedRecord = (record: CatRecord) => {
    localDirtyRef.current = true;
    const stamped: CatRecord = {
      ...record,
      createdBy: memberName.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      isSeed: false,
      records: [stamped, ...prev.records],
    }));
  };

  const handleDeleteRecord = (recordId: string) => {
    localDirtyRef.current = true;
    setState((prev) => ({
      ...prev,
      isSeed: false,
      records: prev.records.filter((r) => r.id !== recordId),
      deletedRecordIds: [...(prev.deletedRecordIds ?? []), recordId].slice(-500),
    }));
  };

  const handleSaveCat = (cat: CatProfile) => {
    localDirtyRef.current = true;
    const stamped: CatProfile = { ...cat, updatedAt: new Date().toISOString() };
    setState((prev) => {
      const exists = prev.cats.some((c) => c.id === stamped.id);
      const cats = exists
        ? prev.cats.map((c) => (c.id === stamped.id ? stamped : c))
        : [...prev.cats, stamped];
      return {
        ...prev,
        isSeed: false,
        cats,
        activeCatId: stamped.id,
      };
    });
  };

  const handleDeleteCat = (catId: string) => {
    localDirtyRef.current = true;
    setState((prev) => {
      const cats = prev.cats.filter((c) => c.id !== catId);
      if (cats.length === 0) return prev;
      const removedIds = prev.records.filter((r) => r.catId === catId).map((r) => r.id);
      return {
        ...prev,
        isSeed: false,
        cats,
        activeCatId: cats[0].id,
        records: prev.records.filter((r) => r.catId !== catId),
        deletedRecordIds: [...(prev.deletedRecordIds ?? []), ...removedIds].slice(-500),
        deletedCatIds: [...(prev.deletedCatIds ?? []), catId].slice(-100),
      };
    });
  };

  const handleSaveType = (type: RecordTypeDefinition) => {
    localDirtyRef.current = true;
    const stamped: RecordTypeDefinition = { ...type, updatedAt: new Date().toISOString() };
    setState((prev) => {
      const exists = prev.recordTypes.some((t) => t.id === stamped.id);
      return {
        ...prev,
        recordTypes: exists
          ? prev.recordTypes.map((t) => (t.id === stamped.id ? stamped : t))
          : [...prev.recordTypes, stamped],
      };
    });
  };

  const handleToggleTypeEnabled = (typeId: string) => {
    localDirtyRef.current = true;
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      recordTypes: prev.recordTypes.map((t) =>
        t.id === typeId ? { ...t, enabled: !t.enabled, updatedAt: nowIso } : t
      ),
    }));
  };

  const handleDeleteType = (typeId: string) => {
    localDirtyRef.current = true;
    setState((prev) => ({
      ...prev,
      recordTypes: prev.recordTypes.filter((t) => t.id !== typeId),
      deletedTypeIds: [...(prev.deletedTypeIds ?? []), typeId].slice(-100),
    }));
  };

  const handleTogglePlugin = (pluginId: string) => {
    setState((prev) => {
      const has = prev.enabledPlugins.includes(pluginId);
      return {
        ...prev,
        enabledPlugins: has
          ? prev.enabledPlugins.filter((id) => id !== pluginId)
          : [...prev.enabledPlugins, pluginId],
      };
    });
  };

  const handleUpdateSyncConfig = (config: SyncConfig) => {
    setState((prev) => ({ ...prev, syncConfig: config }));
  };

  const handleAddMoment = (
    draft: Omit<GrowthMoment, 'id' | 'catId' | 'createdAt' | 'createdBy'>
  ) => {
    localDirtyRef.current = true;
    const nowIso = new Date().toISOString();
    const next: GrowthMoment = {
      ...draft,
      id: `mom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      catId: activeCat.id,
      createdBy: memberName.trim() || undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setState((prev) => ({
      ...prev,
      isSeed: false,
      moments: [next, ...(prev.moments ?? [])].sort(
        (a, b) =>
          new Date(b.date).getTime() - new Date(a.date).getTime() ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    }));
  };

  const handleDeleteMoment = (momentId: string) => {
    localDirtyRef.current = true;
    const target = (state.moments ?? []).find((m) => m.id === momentId);
    if (target) {
      const urls = target.media
        .flatMap((it) => [it.url, it.videoUrl])
        .filter((u): u is string => Boolean(u));
      void deleteCloudMediaUrls(urls, state.syncConfig);
    }
    setState((prev) => ({
      ...prev,
      isSeed: false,
      moments: (prev.moments ?? []).filter((m) => m.id !== momentId),
      deletedMomentIds: [...(prev.deletedMomentIds ?? []), momentId].slice(-300),
    }));
  };

  const handleSaveFood = (food: FoodProduct) => {
    localDirtyRef.current = true;
    const stamped: FoodProduct = { ...food, updatedAt: new Date().toISOString() };
    setState((prev) => {
      const list = prev.foodCatalog ?? [];
      const exists = list.some((f) => f.id === stamped.id);
      return {
        ...prev,
        isSeed: false,
        foodCatalog: exists
          ? list.map((f) => (f.id === stamped.id ? stamped : f))
          : [stamped, ...list],
      };
    });
  };

  const handleDeleteFood = (foodId: string) => {
    localDirtyRef.current = true;
    setState((prev) => ({
      ...prev,
      isSeed: false,
      foodCatalog: (prev.foodCatalog ?? []).filter((f) => f.id !== foodId),
      deletedFoodIds: [...(prev.deletedFoodIds ?? []), foodId].slice(-200),
    }));
  };

  const hasCloud = Boolean(state.syncConfig?.supabaseUrl);

  return (
    <div className="h-[100dvh] overflow-hidden bg-stone-100/80 sm:py-5 flex items-center justify-center">
      {/* 桌面端自动呈 iPhone 尺寸卡片，手机端全屏贴边 */}
      <div className="relative flex h-full sm:h-[844px] sm:max-h-[calc(100vh-2.5rem)] w-full max-w-[430px] flex-col bg-[#FAF8F5] sm:rounded-[40px] sm:shadow-2xl sm:border sm:border-stone-200/80 overflow-hidden">
        {/* 顶部栏：品牌名、云同步状态、多猫切换与档案入口 */}
        <header className="safe-top sticky top-0 z-30 bg-[#FAF8F5]/90 backdrop-blur-xl px-4 pb-3 border-b border-stone-200/60">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="./apple-touch-icon.png"
                alt="杨旺旺の喵"
                className="h-7 w-7 rounded-xl object-cover shadow-xs ring-1 ring-orange-200/70 shrink-0"
              />
              <h1 className="text-base font-extrabold tracking-tight text-stone-900 truncate">
                杨旺旺の喵
              </h1>
              {memberName.trim() && (
                <button
                  type="button"
                  onClick={() => setActiveTab('customize')}
                  className="rounded-full bg-orange-100/80 px-2 py-0.5 text-[10px] font-semibold text-orange-700 shrink-0"
                  title="当前记录人"
                >
                  {memberName.trim()}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {hasCloud && (
                <button
                  type="button"
                  onClick={runCloudSync}
                  className={`flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold active:scale-95 ${
                    syncState === 'error'
                      ? 'border-rose-200 bg-rose-50 text-rose-600'
                      : 'border-sky-200 bg-sky-50 text-sky-700'
                  }`}
                  title="点击立即同步家庭数据"
                >
                  {syncState === 'syncing' ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Cloud className="h-3.5 w-3.5" />
                  )}
                  <span>{syncState === 'syncing' ? '同步中' : syncState === 'error' ? '重试' : '已同步'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setChangelogOpen(true)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white border border-stone-200 text-amber-500 active:scale-95"
                title="版本更新公告"
              >
                <Sparkles className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingCat(activeCat);
                  setCatModalOpen(true);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white border border-stone-200 text-stone-600 active:scale-95"
                title="小猫档案"
              >
                <Settings2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {state.cats.map((cat) => {
              const isActive = cat.id === activeCat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, activeCatId: cat.id }))}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold transition ${
                    isActive
                      ? 'bg-stone-900 text-white shadow-xs'
                      : 'bg-white text-stone-600 border border-stone-200'
                  }`}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setEditingCat(null);
                setCatModalOpen(true);
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-stone-300 bg-white text-stone-500 active:scale-95"
              title="添加小猫"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-stone-500 px-1 flex-wrap">
            {activeCat.gender && (
              <span
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold leading-none ${
                  activeCat.gender === 'boy'
                    ? 'bg-sky-100/90 text-sky-700'
                    : 'bg-pink-100/90 text-pink-600'
                }`}
              >
                <GenderIcon gender={activeCat.gender} className="h-3 w-3 shrink-0" />
                <span>
                  {activeCat.gender === 'boy' ? '弟弟' : '妹妹'}
                  {activeCat.neutered ? ' · 已绝育' : ''}
                </span>
              </span>
            )}
            <span>{activeCat.breed || '可爱小猫'}</span>
            {activeCat.birthday && <span>· {getCatAgeLabel(activeCat.birthday)}</span>}
            {activeCat.notes && <span className="truncate">· {activeCat.notes}</span>}
          </div>
        </header>

        {/* 主内容区域 */}
        <main className="flex-1 overflow-y-auto px-4 pt-4 pb-24">
          {activeTab === 'home' && (
            <HomeView
              cat={activeCat}
              records={activeCatRecords}
              recordTypes={state.recordTypes}
              foodCatalog={foodCatalog}
              enabledPlugins={state.enabledPlugins}
              onOpenRecordModal={(type) => {
                setEditingRecord(null);
                setRecordModalType(type);
              }}
              onEditType={(type) => {
                setEditingType(type);
                setTypeModalOpen(true);
              }}
              onQuickAdd={handleQuickAdd}
              onAddParsedRecord={handleAddParsedRecord}
              onSwitchToTimeline={() => setActiveTab('timeline')}
              onSwitchToCustomize={() => {
                setEditingType(null);
                setTypeModalOpen(true);
              }}
            />
          )}

          {activeTab === 'timeline' && (
            <TimelineView
              records={activeCatRecords}
              recordTypes={state.recordTypes}
              foodCatalog={foodCatalog}
              onEditRecord={(rec, type) => {
                setEditingRecord(rec);
                setRecordModalType(type);
              }}
              onDeleteRecord={handleDeleteRecord}
            />
          )}

          {activeTab === 'moments' && (
            <MomentsView
              cat={activeCat}
              moments={activeCatMoments}
              syncConfig={state.syncConfig}
              onAddMoment={handleAddMoment}
              onDeleteMoment={handleDeleteMoment}
            />
          )}

          {activeTab === 'stats' && (
            <StatsView
              cat={activeCat}
              records={activeCatRecords}
              recordTypes={state.recordTypes}
              foodCatalog={foodCatalog}
              enabledPlugins={state.enabledPlugins}
              onQuickAdd={handleQuickAdd}
            />
          )}

          {activeTab === 'customize' && (
            <CustomizeView
              state={state}
              memberName={memberName}
              notificationPermission={notifPerm}
              onChangeMemberName={handleChangeMemberName}
              onRequestNotification={handleRequestNotification}
              onOpenChangelog={() => setChangelogOpen(true)}
              onCreateFood={() => {
                setEditingFood(null);
                setFoodModalOpen(true);
              }}
              onEditFood={(food) => {
                setEditingFood(food);
                setFoodModalOpen(true);
              }}
              onCreateType={() => {
                setEditingType(null);
                setTypeModalOpen(true);
              }}
              onEditType={(type) => {
                setEditingType(type);
                setTypeModalOpen(true);
              }}
              onToggleTypeEnabled={handleToggleTypeEnabled}
              onDeleteType={handleDeleteType}
              onTogglePlugin={handleTogglePlugin}
              onImportState={(next) => setState(next)}
              onResetDemo={() => setState(createInitialState())}
              onUpdateSyncConfig={handleUpdateSyncConfig}
            />
          )}
        </main>

        {/* iOS 风格毛玻璃底部 Tab 栏 */}
        <nav className="safe-bottom absolute bottom-0 left-0 right-0 z-30 border-t border-stone-200/80 bg-white/90 backdrop-blur-xl px-2 pt-2">
          <div className="grid grid-cols-5 gap-1">
            {(
              [
                { key: 'home', label: '首页', icon: Home },
                { key: 'timeline', label: '记录', icon: Clock },
                { key: 'moments', label: '成长', icon: Camera },
                { key: 'stats', label: '统计', icon: BarChart3 },
                { key: 'customize', label: '定制', icon: SlidersHorizontal },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold transition ${
                    active ? 'text-orange-500' : 'text-stone-400'
                  }`}
                >
                  <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* 动态记录弹窗 */}
        <RecordModal
          open={Boolean(recordModalType)}
          type={recordModalType}
          editingRecord={editingRecord}
          foodCatalog={foodCatalog}
          onOpenAddFood={() => {
            setEditingFood(null);
            setFoodModalOpen(true);
          }}
          onClose={() => {
            setRecordModalType(null);
            setEditingRecord(null);
          }}
          onSave={handleSaveRecord}
        />

        {/* 多猫档案弹窗 */}
        <CatProfileModal
          open={catModalOpen}
          editingCat={editingCat}
          latestWeightKg={latestWeightKg}
          canDelete={state.cats.length > 1}
          onClose={() => setCatModalOpen(false)}
          onSave={handleSaveCat}
          onDelete={handleDeleteCat}
        />

        {/* 食品库（拍照解析成分表与含水量） */}
        <FoodCatalogModal
          open={foodModalOpen}
          editingFood={editingFood}
          syncConfig={state.syncConfig}
          onClose={() => {
            setFoodModalOpen(false);
            setEditingFood(null);
          }}
          onSave={handleSaveFood}
          onDelete={handleDeleteFood}
        />

        {/* 自定义记录模块编辑器 */}
        <CustomTypeModal
          open={typeModalOpen}
          editingType={editingType}
          onClose={() => {
            setTypeModalOpen(false);
            setEditingType(null);
          }}
          onSave={handleSaveType}
        />

        {/* 版本更新公告弹窗 */}
        <ChangelogModal
          open={changelogOpen}
          isFirstSeen={isFirstSeenRelease}
          notificationPermission={notifPerm}
          onRequestNotification={handleRequestNotification}
          onClose={handleCloseChangelog}
        />
      </div>
    </div>
  );
}

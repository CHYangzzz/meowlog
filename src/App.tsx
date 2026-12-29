import React, { useEffect, useState } from 'react';
import { BarChart3, Clock, Home, Plus, Settings2, SlidersHorizontal } from 'lucide-react';
import { AppState, CatProfile, CatRecord, RecordTypeDefinition, SyncConfig } from './types';
import { createInitialState } from './lib/defaults';
import { getCatAgeLabel } from './lib/helpers';
import { loadState, saveState } from './lib/storage';
import { HomeView } from './components/HomeView';
import { TimelineView } from './components/TimelineView';
import { StatsView } from './components/StatsView';
import { CustomizeView } from './components/CustomizeView';
import { RecordModal } from './components/RecordModal';
import { CatProfileModal } from './components/CatProfileModal';
import { CustomTypeModal } from './components/CustomTypeModal';

type TabKey = 'home' | 'timeline' | 'stats' | 'customize';

export function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [activeTab, setActiveTab] = useState<TabKey>('home');

  const [recordModalType, setRecordModalType] = useState<RecordTypeDefinition | null>(null);
  const [editingRecord, setEditingRecord] = useState<CatRecord | null>(null);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CatProfile | null>(null);

  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<RecordTypeDefinition | null>(null);

  useEffect(() => {
    saveState(state);
  }, [state]);

  const activeCat =
    state.cats.find((c) => c.id === state.activeCatId) ?? state.cats[0];

  const activeCatRecords = state.records.filter((r) => r.catId === activeCat?.id);

  const handleSaveRecord = (data: {
    typeId: string;
    timestamp: string;
    payload: Record<string, string | number | boolean>;
    note?: string;
    photoDataUrl?: string;
    existingId?: string;
  }) => {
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
      };
      return {
        ...prev,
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
    setState((prev) => ({
      ...prev,
      records: [record, ...prev.records],
    }));
  };

  const handleDeleteRecord = (recordId: string) => {
    setState((prev) => ({
      ...prev,
      records: prev.records.filter((r) => r.id !== recordId),
    }));
  };

  const handleSaveCat = (cat: CatProfile) => {
    setState((prev) => {
      const exists = prev.cats.some((c) => c.id === cat.id);
      const cats = exists
        ? prev.cats.map((c) => (c.id === cat.id ? cat : c))
        : [...prev.cats, cat];
      return {
        ...prev,
        cats,
        activeCatId: cat.id,
      };
    });
  };

  const handleDeleteCat = (catId: string) => {
    setState((prev) => {
      const cats = prev.cats.filter((c) => c.id !== catId);
      if (cats.length === 0) return prev;
      return {
        ...prev,
        cats,
        activeCatId: cats[0].id,
        records: prev.records.filter((r) => r.catId !== catId),
      };
    });
  };

  const handleSaveType = (type: RecordTypeDefinition) => {
    setState((prev) => {
      const exists = prev.recordTypes.some((t) => t.id === type.id);
      return {
        ...prev,
        recordTypes: exists
          ? prev.recordTypes.map((t) => (t.id === type.id ? type : t))
          : [...prev.recordTypes, type],
      };
    });
  };

  const handleToggleTypeEnabled = (typeId: string) => {
    setState((prev) => ({
      ...prev,
      recordTypes: prev.recordTypes.map((t) =>
        t.id === typeId ? { ...t, enabled: !t.enabled } : t
      ),
    }));
  };

  const handleDeleteType = (typeId: string) => {
    setState((prev) => ({
      ...prev,
      recordTypes: prev.recordTypes.filter((t) => t.id !== typeId),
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

  return (
    <div className="h-[100dvh] overflow-hidden bg-stone-100/80 sm:py-5 flex items-center justify-center">
      {/* 桌面端自动呈 iPhone 尺寸卡片，手机端全屏贴边 */}
      <div className="relative flex h-full sm:h-[844px] sm:max-h-[calc(100vh-2.5rem)] w-full max-w-[430px] flex-col bg-[#FAF8F5] sm:rounded-[40px] sm:shadow-2xl sm:border sm:border-stone-200/80 overflow-hidden">
        {/* 顶部栏：品牌名、多猫切换与档案入口 */}
        <header className="safe-top sticky top-0 z-30 bg-[#FAF8F5]/90 backdrop-blur-xl px-4 pb-3 border-b border-stone-200/60">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-base leading-none">🐾</span>
              <h1 className="text-base font-extrabold tracking-tight text-stone-900">
                杨旺旺の喵
              </h1>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingCat(activeCat);
                setCatModalOpen(true);
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white border border-stone-200 text-stone-600 active:scale-95"
              title="小猫档案"
            >
              <Settings2 className="h-4 w-4" />
            </button>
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

          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-stone-500 px-1">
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
              enabledPlugins={state.enabledPlugins}
              onOpenRecordModal={(type) => {
                setEditingRecord(null);
                setRecordModalType(type);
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
              onEditRecord={(rec, type) => {
                setEditingRecord(rec);
                setRecordModalType(type);
              }}
              onDeleteRecord={handleDeleteRecord}
            />
          )}

          {activeTab === 'stats' && (
            <StatsView
              cat={activeCat}
              records={activeCatRecords}
              recordTypes={state.recordTypes}
              enabledPlugins={state.enabledPlugins}
              onQuickAdd={handleQuickAdd}
            />
          )}

          {activeTab === 'customize' && (
            <CustomizeView
              state={state}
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
        <nav className="safe-bottom absolute bottom-0 left-0 right-0 z-30 border-t border-stone-200/80 bg-white/90 backdrop-blur-xl px-4 pt-2">
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { key: 'home', label: '首页', icon: Home },
                { key: 'timeline', label: '记录', icon: Clock },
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
          canDelete={state.cats.length > 1}
          onClose={() => setCatModalOpen(false)}
          onSave={handleSaveCat}
          onDelete={handleDeleteCat}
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
      </div>
    </div>
  );
}

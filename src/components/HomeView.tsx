import React, { useRef, useState } from 'react';
import { BellRing, Check, Mic, MicOff, Pencil, Plus, Sparkles, ArrowRight } from 'lucide-react';
import { CatProfile, CatRecord, FoodProduct, RecordTypeDefinition } from '../types';
import { COLOR_STYLES } from '../lib/defaults';
import {
  computeReminders,
  formatRecordSummary,
  formatTime,
  isSameDay,
} from '../lib/helpers';
import { buildRecordFromQuickEntry, parseQuickText } from '../lib/quickParser';
import { useVoiceInput } from '../lib/voice';
import { PLUGIN_REGISTRY } from '../plugins/registry';

interface HomeViewProps {
  cat: CatProfile;
  records: CatRecord[];
  recordTypes: RecordTypeDefinition[];
  foodCatalog: FoodProduct[];
  enabledPlugins: string[];
  onOpenRecordModal: (type: RecordTypeDefinition) => void;
  onEditType: (type: RecordTypeDefinition) => void;
  onQuickAdd: (typeId: string, payload: Record<string, string | number | boolean>, note?: string) => void;
  onAddParsedRecord: (record: CatRecord) => void;
  onSwitchToTimeline: () => void;
  onSwitchToCustomize: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  cat,
  records,
  recordTypes,
  foodCatalog,
  enabledPlugins,
  onOpenRecordModal,
  onEditType,
  onQuickAdd,
  onAddParsedRecord,
  onSwitchToTimeline,
  onSwitchToCustomize,
}) => {
  const [quickText, setQuickText] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [showAllReminders, setShowAllReminders] = useState(false);
  const quickInputRef = useRef<HTMLInputElement | null>(null);

  const voice = useVoiceInput({
    onTranscript: (text) => {
      setQuickText(text);
    },
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const today = new Date();
  const todayRecords = records
    .filter((r) => isSameDay(new Date(r.timestamp), today))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const todayFoodCount = todayRecords.filter((r) => r.typeId === 'food').length;
  const todayFoodGrams = todayRecords
    .filter((r) => r.typeId === 'food')
    .reduce((sum, r) => sum + (Number(r.payload.amount) || 0), 0);

  const latestWeight = records
    .filter((r) => r.typeId === 'weight')
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];

  const reminders = computeReminders(records, recordTypes);
  const urgentReminders = reminders.filter((r) => r.daysLeft <= 10);
  const displayedReminders =
    showAllReminders || urgentReminders.length === 0 ? reminders : urgentReminders;

  const quickTypes = recordTypes.filter((t) => t.enabled && t.showInQuickBar);
  const typeMap = new Map(recordTypes.map((t) => [t.id, t]));

  const parsedPreview = parseQuickText(quickText, recordTypes);

  const handleQuickTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedPreview) return;
    if (voice.listening) voice.stop();
    const rec = buildRecordFromQuickEntry(cat.id, parsedPreview);
    onAddParsedRecord(rec);
    setQuickText('');
    voice.clearHint();
    showToast(`已记：${parsedPreview.summary}`);
  };

  const handleVoiceClick = () => {
    if (!voice.supported) {
      quickInputRef.current?.focus();
    }
    voice.toggle();
  };

  const handleInstantPreset = (
    typeId: string,
    label: string,
    payload: Record<string, string | number | boolean>
  ) => {
    onQuickAdd(typeId, payload);
    showToast(`已打卡：${label}`);
  };

  const homePlugins = PLUGIN_REGISTRY.filter(
    (p) => p.placement === 'home' && enabledPlugins.includes(p.id)
  );

  return (
    <div className="space-y-4 pb-6">
      {toast && (
        <div className="fixed left-1/2 top-14 z-50 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-stone-900/90 px-4 py-2 text-xs font-medium text-white shadow-lg">
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* 一句话 / 语音智能速记 */}
      <form
        onSubmit={handleQuickTextSubmit}
        className={`rounded-3xl bg-white border p-3 shadow-xs transition ${
          voice.listening ? 'border-rose-300 ring-2 ring-rose-100' : 'border-stone-200/80'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-orange-500">
            <Sparkles className="h-4 w-4" />
          </span>
          <input
            ref={quickInputRef}
            type="text"
            value={quickText}
            onChange={(e) => {
              setQuickText(e.target.value);
              if (voice.hint && !voice.listening) voice.clearHint();
            }}
            placeholder="打字或点右侧语音：如「喝了50毫升水」"
            className="min-w-0 flex-1 bg-transparent text-sm text-stone-800 placeholder:text-stone-400 outline-none"
          />
          <button
            type="button"
            onClick={handleVoiceClick}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl transition active:scale-95 ${
              voice.listening
                ? 'bg-rose-500 text-white animate-pulse shadow-sm'
                : 'bg-stone-100 text-stone-600 hover:bg-orange-50 hover:text-orange-600'
            }`}
            title={voice.listening ? '停止语音输入' : '语音速记'}
          >
            {voice.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          {parsedPreview && (
            <button
              type="submit"
              className="shrink-0 rounded-2xl bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white active:scale-95"
            >
              记下
            </button>
          )}
        </div>
        {voice.hint && (
          <div
            className={`mt-2 rounded-2xl px-3 py-1.5 text-[11px] ${
              voice.listening
                ? 'bg-rose-50 text-rose-600 font-medium'
                : 'bg-stone-50 text-stone-500'
            }`}
          >
            {voice.listening ? '🎙️ ' : '💡 '}
            {voice.hint}
          </div>
        )}
        {parsedPreview && (
          <div className="mt-2 flex items-center justify-between rounded-2xl bg-orange-50/70 px-3 py-1.5 text-xs text-orange-800">
            <span>识别结果：{parsedPreview.summary}</span>
            <span className="text-[11px] text-orange-500">点「记下」保存</span>
          </div>
        )}
      </form>

      {/* 首页代码级插件位（如今日饮水达标助手） */}
      {homePlugins.map((plugin) => (
        <div key={plugin.id}>
          {plugin.render({
            cat,
            records,
            recordTypes,
            foodCatalog,
            onQuickAdd: (typeId, payload) => {
              onQuickAdd(typeId, payload);
              showToast(`已记录 +${payload.amount ?? ''}ml`);
            },
          })}
        </div>
      ))}

      {/* 今日概览双卡 */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-white border border-stone-100 p-3.5 shadow-xs">
          <div className="text-xs text-stone-400">🍖 今日饮食</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-xl font-bold text-stone-900">{todayFoodGrams}</span>
            <span className="text-xs text-stone-500">g</span>
            <span className="ml-auto rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-600">
              {todayFoodCount} 餐
            </span>
          </div>
        </div>
        <div className="rounded-3xl bg-white border border-stone-100 p-3.5 shadow-xs">
          <div className="text-xs text-stone-400">⚖️ 最近体重</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-xl font-bold text-stone-900">
              {latestWeight ? String(latestWeight.payload.kg) : '--'}
            </span>
            <span className="text-xs text-stone-500">kg</span>
          </div>
        </div>
      </div>

      {/* 周期提醒（驱虫、剪指甲、自定义周期项 — 支持直接点频率修改天数） */}
      {reminders.length > 0 && (
        <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-stone-700">
              <BellRing className="h-3.5 w-3.5 text-orange-500" />
              <span>周期提醒</span>
            </div>
            {reminders.length > urgentReminders.length && urgentReminders.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowAllReminders((v) => !v)}
                className="text-[11px] font-medium text-orange-600 active:opacity-70"
              >
                {showAllReminders ? '收起远期' : `全部周期 (${reminders.length})`}
              </button>
            ) : (
              <span className="text-[11px] text-stone-400">点频率可改天数</span>
            )}
          </div>
          <div className="space-y-2">
            {displayedReminders.map((item) => {
              const overdue = item.daysLeft < 0;
              const dueToday = item.daysLeft === 0;
              return (
                <div
                  key={item.type.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-stone-50 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-lg shrink-0">{item.type.emoji}</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-stone-800 truncate">
                          {item.type.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => onEditType(item.type)}
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white border border-stone-200 px-2 py-0.5 text-[10px] font-medium text-stone-500 hover:border-orange-300 hover:text-orange-600 active:scale-95"
                          title={`修改${item.type.name}的提醒频率`}
                        >
                          <span>每{item.type.cycleDays}天</span>
                          <Pencil className="h-2.5 w-2.5" />
                        </button>
                      </div>
                      <div
                        className={`text-xs ${
                          !item.lastRecord
                            ? 'text-stone-500'
                            : overdue
                            ? 'text-rose-600 font-medium'
                            : dueToday
                            ? 'text-orange-600 font-medium'
                            : 'text-stone-500'
                        }`}
                      >
                        {!item.lastRecord
                          ? '首次待记录'
                          : overdue
                          ? `已逾期 ${Math.abs(item.daysLeft)} 天`
                          : dueToday
                          ? '今天到期'
                          : `${item.daysLeft} 天后到期`}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenRecordModal(item.type)}
                    className="shrink-0 rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white active:scale-95"
                  >
                    去打卡
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 极速打卡网格 */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-stone-800">快速记录</h3>
          <button
            type="button"
            onClick={onSwitchToCustomize}
            className="flex items-center gap-0.5 text-xs font-medium text-orange-600 active:opacity-70"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>自定义新项</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {quickTypes.map((type) => {
            const theme = COLOR_STYLES[type.color] ?? COLOR_STYLES.orange;
            return (
              <button
                key={type.id}
                type="button"
                onClick={() => onOpenRecordModal(type)}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border ${theme.border} ${theme.soft} py-3 px-2 active:scale-95 transition`}
              >
                <span className="text-2xl leading-none">{type.emoji}</span>
                <span className={`text-xs font-semibold ${theme.text} truncate max-w-full`}>
                  {type.name}
                </span>
              </button>
            );
          })}
        </div>

        {/* 一键预设胶囊 */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {quickTypes.flatMap((t) =>
            (t.quickPresets ?? []).map((preset) => (
              <button
                key={`${t.id}-${preset.label}`}
                type="button"
                onClick={() => handleInstantPreset(t.id, preset.label, preset.payload)}
                className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700 hover:bg-stone-200 active:scale-95 transition"
              >
                ⚡ {preset.label}
              </button>
            ))
          )}
        </div>
      </div>

      {/* 今日时间线预览 */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-stone-800">今日记录 ({todayRecords.length})</h3>
          <button
            type="button"
            onClick={onSwitchToTimeline}
            className="flex items-center gap-1 text-xs text-stone-500 active:opacity-70"
          >
            <span>全部记录</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {todayRecords.length === 0 ? (
          <p className="py-5 text-center text-xs text-stone-400">
            今天还没有记录，点上方快捷按钮 3 秒打卡吧 🐾
          </p>
        ) : (
          <div className="space-y-2.5">
            {todayRecords.slice(0, 6).map((rec) => {
              const type = typeMap.get(rec.typeId);
              const theme = COLOR_STYLES[type?.color ?? 'orange'];
              const tags = formatRecordSummary(rec, type, foodCatalog);
              return (
                <div
                  key={rec.id}
                  className="flex items-start gap-3 rounded-2xl bg-stone-50/80 px-3 py-2.5"
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-lg ${theme.soft}`}>
                    {type?.emoji ?? '📝'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-stone-800">
                        {type?.name ?? rec.typeId}
                      </span>
                      <span className="text-[11px] text-stone-400">
                        {rec.createdBy ? `${rec.createdBy} · ` : ''}
                        {formatTime(rec.timestamp)}
                      </span>
                    </div>
                    {tags.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {tags.map((tag, idx) => (
                          <span
                            key={idx}
                            className="rounded-lg bg-white px-2 py-0.5 text-[11px] font-medium text-stone-600 border border-stone-100"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    {rec.note && (
                      <p className="mt-1 text-xs text-stone-500 line-clamp-2">{rec.note}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

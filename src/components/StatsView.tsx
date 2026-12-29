import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  RefreshCw,
  Settings,
  Sparkles,
} from 'lucide-react';
import { AiConfig, CatProfile, CatRecord, FoodProduct, RecordTypeDefinition } from '../types';
import { formatShortDate, generateVetReport, isSameDay } from '../lib/helpers';
import { computeDayHydration, getEffectiveWaterGoal } from '../lib/hydration';
import {
  loadAiConfig,
  runLlmTrendAnalysis,
  runLocalTrendAnalysis,
  saveAiConfig,
  TrendAnalysisResult,
} from '../lib/aiAnalysis';
import { PLUGIN_REGISTRY } from '../plugins/registry';

interface StatsViewProps {
  cat: CatProfile;
  records: CatRecord[];
  recordTypes: RecordTypeDefinition[];
  foodCatalog: FoodProduct[];
  enabledPlugins: string[];
  onQuickAdd: (typeId: string, payload: Record<string, string | number | boolean>) => void;
}

type RangeDays = 7 | 14 | 30;

/** 通用每日趋势柱状图（自动适配 7 / 14 / 30 天） */
const DailyBarChart: React.FC<{
  title: string;
  subtitle: string;
  unit: string;
  data: Array<{ label: string; value: number; isToday: boolean }>;
  goal?: number;
  barColorClass: string;
  reachedColorClass?: string;
}> = ({ title, subtitle, unit, data, goal, barColorClass, reachedColorClass }) => {
  const maxVal = Math.max(goal ?? 0, ...data.map((d) => d.value), 10);
  const activeVals = data.filter((d) => d.value > 0).map((d) => d.value);
  const avg = activeVals.length
    ? Math.round(activeVals.reduce((a, b) => a + b, 0) / activeVals.length)
    : 0;
  const labelStep = data.length <= 7 ? 1 : data.length <= 14 ? 2 : 5;

  return (
    <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div>
          <h3 className="text-sm font-bold text-stone-800">{title}</h3>
          <p className="text-[11px] text-stone-400">
            有记录日均 {avg}
            {unit}
          </p>
        </div>
        <span className="text-[11px] font-medium text-stone-500">{subtitle}</span>
      </div>

      <div className="relative pt-3">
        {goal && goal > 0 ? (
          <div
            className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-sky-300/80"
            style={{
              bottom: `${22 + Math.min(100, (goal / maxVal) * 100) * 0.92}px`,
            }}
          />
        ) : null}
        <div
          className="grid gap-1 items-end h-28"
          style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}
        >
          {data.map((day, idx) => {
            const hPct = day.value > 0 ? Math.max(6, Math.round((day.value / maxVal) * 100)) : 3;
            const reached = goal ? day.value >= goal : false;
            const showLabel = idx === data.length - 1 || idx % labelStep === 0;
            return (
              <div key={day.label} className="flex flex-col items-center justify-end h-full min-w-0">
                {data.length <= 7 && (
                  <span className="mb-1 text-[9px] font-medium text-stone-500 truncate">
                    {day.value > 0 ? day.value : ''}
                  </span>
                )}
                <div className="w-full flex items-end justify-center h-[92px]">
                  <div
                    className={`w-full max-w-[22px] rounded-t-lg transition-all ${
                      day.value === 0
                        ? 'bg-stone-100'
                        : reached && reachedColorClass
                        ? reachedColorClass
                        : barColorClass
                    }`}
                    style={{ height: `${hPct}%` }}
                    title={`${day.label}: ${day.value}${unit}`}
                  />
                </div>
                <span
                  className={`mt-1 text-[9px] truncate ${
                    day.isToday ? 'font-bold text-orange-600' : 'text-stone-400'
                  }`}
                >
                  {showLabel ? (day.isToday ? '今' : day.label) : ''}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const StatsView: React.FC<StatsViewProps> = ({
  cat,
  records,
  recordTypes,
  foodCatalog,
  enabledPlugins,
  onQuickAdd,
}) => {
  const [rangeDays, setRangeDays] = useState<RangeDays>(14);
  const [showReport, setShowReport] = useState(false);
  const [copied, setCopied] = useState(false);

  const [aiConfig, setAiConfig] = useState<AiConfig>(() => loadAiConfig());
  const [showAiSettings, setShowAiSettings] = useState(false);
  const [llmResult, setLlmResult] = useState<TrendAnalysisResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const { goalMl: effectiveWaterGoal, isAuto: autoWaterGoal, weightKg } = useMemo(
    () => getEffectiveWaterGoal(cat, records),
    [cat, records]
  );

  const localAnalysis = useMemo(
    () => runLocalTrendAnalysis(cat, records, recordTypes, rangeDays, foodCatalog),
    [cat, records, recordTypes, rangeDays, foodCatalog]
  );

  const activeAnalysis = llmResult ?? localAnalysis;

  const buildDailySeries = (typeId: string, fieldKey: string) => {
    const list: Array<{ label: string; value: number; isToday: boolean }> = [];
    const today = new Date();
    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      const value = records
        .filter((r) => r.typeId === typeId && isSameDay(new Date(r.timestamp), d))
        .reduce((sum, r) => sum + (Number(r.payload[fieldKey]) || 0), 0);
      list.push({
        label: formatShortDate(d),
        value: Math.round(value * 10) / 10,
        isToday: i === 0,
      });
    }
    return list;
  };

  // 总饮水趋势 = 主动喝水 + 食物含水
  const waterSeries = useMemo(() => {
    const list: Array<{ label: string; value: number; isToday: boolean }> = [];
    const today = new Date();
    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      const { totalMl } = computeDayHydration(records, d, foodCatalog);
      list.push({ label: formatShortDate(d), value: totalMl, isToday: i === 0 });
    }
    return list;
  }, [records, rangeDays, foodCatalog]);
  const foodSeries = useMemo(() => buildDailySeries('food', 'amount'), [records, rangeDays]);

  const weightPoints = useMemo(() => {
    return records
      .filter((r) => r.typeId === 'weight' && Number(r.payload.kg) > 0)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
      .slice(-10)
      .map((r) => ({
        label: formatShortDate(new Date(r.timestamp)),
        kg: Number(r.payload.kg),
      }));
  }, [records]);

  const litterStats = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - rangeDays);
    const list = records.filter(
      (r) => r.typeId === 'litter' && new Date(r.timestamp) >= cutoff
    );
    const counts = new Map<string, number>();
    for (const r of list) {
      const key = String(r.payload.stool || '正常成型');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return {
      total: list.length,
      breakdown: Array.from(counts.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [records, rangeDays]);

  // 自动为任意自定义数值模块生成趋势图
  const customNumericCharts = useMemo(() => {
    const out: Array<{
      id: string;
      title: string;
      unit: string;
      data: Array<{ label: string; value: number; isToday: boolean }>;
    }> = [];
    for (const t of recordTypes) {
      if (!t.enabled || ['water', 'food', 'weight', 'medical'].includes(t.id)) continue;
      const numField = t.fields.find((f) => f.type === 'number');
      if (!numField) continue;
      const data = buildDailySeries(t.id, numField.key);
      if (data.some((d) => d.value > 0)) {
        out.push({
          id: `${t.id}-${numField.key}`,
          title: `${t.emoji} ${t.name} · ${numField.label}`,
          unit: numField.unit ?? '',
          data,
        });
      }
    }
    return out;
  }, [recordTypes, records, rangeDays]);

  const vetReportText = useMemo(
    () => generateVetReport(cat, records, recordTypes, rangeDays, foodCatalog),
    [cat, records, recordTypes, rangeDays, foodCatalog]
  );

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(vetReportText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert('复制失败，请手动选中复制');
    }
  };

  const handleRunAiAnalysis = async () => {
    setAiError(null);
    if (!aiConfig.endpoint.trim() || !aiConfig.apiKey.trim()) {
      setLlmResult(null);
      return;
    }
    saveAiConfig(aiConfig);
    setAiLoading(true);
    try {
      const enhanced = await runLlmTrendAnalysis(
        localAnalysis,
        cat,
        records,
        rangeDays,
        aiConfig
      );
      setLlmResult(enhanced);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : '大模型分析失败，已展示内置智能分析');
    } finally {
      setAiLoading(false);
    }
  };

  const statsPlugins = PLUGIN_REGISTRY.filter(
    (p) => p.placement === 'stats' && enabledPlugins.includes(p.id)
  );

  const renderWeightChart = () => {
    if (weightPoints.length < 2) {
      return (
        <p className="py-6 text-center text-xs text-stone-400">
          至少记录 2 次体重后将自动绘制成长变化曲线
        </p>
      );
    }
    const minKg = Math.min(...weightPoints.map((p) => p.kg)) - 0.15;
    const maxKg = Math.max(...weightPoints.map((p) => p.kg)) + 0.15;
    const range = Math.max(0.2, maxKg - minKg);
    const width = 300;
    const height = 110;
    const padX = 24;
    const padY = 18;

    const coords = weightPoints.map((p, idx) => {
      const x =
        padX + (idx / Math.max(1, weightPoints.length - 1)) * (width - padX * 2);
      const y = height - padY - ((p.kg - minKg) / range) * (height - padY * 2);
      return { ...p, x, y };
    });

    const pathD = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    return (
      <svg viewBox={`0 0 ${width} ${height + 16}`} className="w-full overflow-visible">
        <path
          d={pathD}
          fill="none"
          stroke="#8b5cf6"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {coords.map((c, idx) => (
          <g key={idx}>
            <circle cx={c.x} cy={c.y} r="4.5" fill="#8b5cf6" stroke="#fff" strokeWidth="2" />
            <text
              x={c.x}
              y={c.y - 9}
              textAnchor="middle"
              className="fill-stone-700 text-[9px] font-semibold"
            >
              {c.kg}
            </text>
            <text
              x={c.x}
              y={height + 10}
              textAnchor="middle"
              className="fill-stone-400 text-[9px]"
            >
              {c.label}
            </text>
          </g>
        ))}
      </svg>
    );
  };

  return (
    <div className="space-y-4 pb-6">
      {/* 时间范围切换 */}
      <div className="flex items-center justify-between rounded-2xl bg-white border border-stone-100 p-1.5 shadow-xs">
        {([7, 14, 30] as RangeDays[]).map((d) => {
          const active = rangeDays === d;
          return (
            <button
              key={d}
              type="button"
              onClick={() => {
                setRangeDays(d);
                setLlmResult(null);
              }}
              className={`flex-1 rounded-xl py-1.5 text-xs font-bold transition ${
                active ? 'bg-stone-900 text-white shadow-xs' : 'text-stone-500'
              }`}
            >
              近 {d} 天
            </button>
          );
        })}
      </div>

      {/* ✨ AI 健康趋势分析 */}
      <div className="rounded-3xl bg-gradient-to-br from-violet-50 via-indigo-50/60 to-sky-50/60 border border-violet-100 p-4 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <Sparkles className="h-4 w-4 text-violet-600" />
              <h3 className="text-sm font-extrabold text-stone-900">AI 趋势分析</h3>
              <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-violet-700 border border-violet-100">
                {activeAnalysis.source === 'llm' ? '大模型深度解读' : '智能评估'} · {activeAnalysis.score}分
              </span>
            </div>
            <p className="mt-1 text-xs font-semibold text-stone-800">{activeAnalysis.headline}</p>
            <p className="mt-0.5 text-[11px] text-stone-500">{activeAnalysis.summary}</p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowAiSettings((v) => !v)}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 border border-violet-100 text-stone-500"
              title="配置自定义大模型 API（可选）"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
            {aiConfig.apiKey && (
              <button
                type="button"
                disabled={aiLoading}
                onClick={handleRunAiAnalysis}
                className="flex items-center gap-1 rounded-full bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white active:scale-95 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${aiLoading ? 'animate-spin' : ''}`} />
                <span>深度分析</span>
              </button>
            )}
          </div>
        </div>

        {showAiSettings && (
          <div className="rounded-2xl bg-white/90 border border-violet-100 p-3 space-y-2">
            <div className="text-[11px] font-semibold text-stone-700">
              可选：接入 OpenAI / DeepSeek / 通义千问等兼容 API（仅保存在本机）
            </div>
            <input
              type="url"
              value={aiConfig.endpoint}
              onChange={(e) => setAiConfig({ ...aiConfig, endpoint: e.target.value })}
              placeholder="API Base URL（如 https://api.deepseek.com/v1）"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs outline-none focus:border-violet-400 focus:bg-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="password"
                value={aiConfig.apiKey}
                onChange={(e) => setAiConfig({ ...aiConfig, apiKey: e.target.value })}
                placeholder="API Key"
                className="rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs outline-none focus:border-violet-400 focus:bg-white"
              />
              <input
                type="text"
                value={aiConfig.model}
                onChange={(e) => setAiConfig({ ...aiConfig, model: e.target.value })}
                placeholder="模型名（如 deepseek-chat）"
                className="rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs outline-none focus:border-violet-400 focus:bg-white"
              />
            </div>
            <button
              type="button"
              disabled={aiLoading}
              onClick={handleRunAiAnalysis}
              className="w-full rounded-xl bg-violet-600 py-2 text-xs font-semibold text-white active:scale-[0.98]"
            >
              {aiLoading ? '大模型分析中...' : '保存并运行 AI 深度分析'}
            </button>
            {aiError && <p className="text-[11px] text-rose-600">{aiError}</p>}
          </div>
        )}

        <div className="space-y-2">
          {activeAnalysis.blocks.map((b, i) => (
            <div
              key={i}
              className="rounded-2xl bg-white/85 border border-white px-3 py-2.5"
            >
              <div className="flex items-center gap-1.5">
                <span>{b.emoji}</span>
                <span className="text-xs font-bold text-stone-800">{b.title}</span>
                <span
                  className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    b.level === 'good'
                      ? 'bg-emerald-50 text-emerald-700'
                      : b.level === 'warn'
                      ? 'bg-rose-50 text-rose-600'
                      : 'bg-stone-100 text-stone-500'
                  }`}
                >
                  {b.level === 'good' ? '良好' : b.level === 'warn' ? '需留意' : '提示'}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-stone-600">{b.detail}</p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-white/75 px-3 py-2.5">
          <div className="text-[11px] font-bold text-violet-700 mb-1">💡 护理建议</div>
          <ul className="space-y-1">
            {activeAnalysis.recommendations.map((rec, idx) => (
              <li key={idx} className="text-[11px] leading-relaxed text-stone-700">
                • {rec}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 1. 总饮水量趋势（主动喝水 + 食物含水） */}
      <DailyBarChart
        title={`💧 近 ${rangeDays} 天总饮水 (ml · 含食物水分)`}
        subtitle={`目标 ${effectiveWaterGoal}ml/天${autoWaterGoal && weightKg ? ` (${weightKg}kg×50)` : ''}`}
        unit="ml"
        data={waterSeries}
        goal={effectiveWaterGoal}
        barColorClass="bg-sky-300"
        reachedColorClass="bg-gradient-to-t from-sky-500 to-cyan-400"
      />

      {/* 2. 饮食克数趋势 */}
      <DailyBarChart
        title={`🍖 近 ${rangeDays} 天饮食摄入 (g)`}
        subtitle="每日总克数"
        unit="g"
        data={foodSeries}
        barColorClass="bg-gradient-to-t from-orange-400 to-amber-300"
      />

      {/* 3. 体重变化趋势 */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-bold text-stone-800">⚖️ 体重成长曲线 (kg)</h3>
          <span className="text-[11px] text-stone-400">最近 {weightPoints.length} 次</span>
        </div>
        {renderWeightChart()}
      </div>

      {/* 4. 排便与肠胃状态分布 */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-sm font-bold text-stone-800">💩 排便与健康分布</h3>
          <span className="text-[11px] text-stone-400">
            近 {rangeDays} 天共 {litterStats.total} 次
          </span>
        </div>
        {litterStats.total === 0 ? (
          <p className="py-3 text-center text-xs text-stone-400">
            近 {rangeDays} 天暂无排便/健康记录
          </p>
        ) : (
          <div className="space-y-2">
            {litterStats.breakdown.map(([label, count]) => {
              const pct = Math.round((count / litterStats.total) * 100);
              const isNormal = label === '正常成型';
              return (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-stone-700">{label}</span>
                    <span className="text-stone-500">
                      {count} 次 ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100">
                    <div
                      className={`h-full rounded-full ${
                        isNormal ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. 自定义数值模块趋势图 */}
      {customNumericCharts.map((chart) => (
        <DailyBarChart
          key={chart.id}
          title={chart.title}
          subtitle={`近 ${rangeDays} 天自定义指标`}
          unit={chart.unit}
          data={chart.data}
          barColorClass="bg-gradient-to-t from-teal-500 to-emerald-400"
        />
      ))}

      {/* 6. 统计页插件位（如罐头红黑榜） */}
      {statsPlugins.map((plugin) => (
        <div key={plugin.id}>
          {plugin.render({ cat, records, recordTypes, onQuickAdd })}
        </div>
      ))}

      {/* 7. 一键生成就医健康摘要 */}
      <div className="rounded-3xl bg-gradient-to-br from-orange-50 to-amber-50/70 border border-orange-100 p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-stone-800 flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-orange-500" />
              <span>近 {rangeDays} 天就医健康摘要</span>
            </h3>
            <p className="mt-0.5 text-xs text-stone-500">
              去宠物医院前一键汇总性别、饮水、体重、驱虫与异常排便记录
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowReport((v) => !v)}
            className="shrink-0 rounded-2xl bg-orange-500 px-3.5 py-2 text-xs font-semibold text-white active:scale-95"
          >
            {showReport ? '收起' : '生成摘要'}
          </button>
        </div>

        {showReport && (
          <div className="mt-3 space-y-2">
            <pre className="whitespace-pre-wrap rounded-2xl bg-white p-3 text-xs leading-relaxed text-stone-700 border border-orange-100 font-sans">
              {vetReportText}
            </pre>
            <button
              type="button"
              onClick={handleCopyReport}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-stone-900 py-2.5 text-xs font-semibold text-white active:scale-95"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? '已复制到剪贴板' : '一键复制给宠物医生'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

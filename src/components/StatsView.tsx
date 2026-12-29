import React, { useMemo, useState } from 'react';
import { Check, Copy, FileText } from 'lucide-react';
import { CatProfile, CatRecord, RecordTypeDefinition } from '../types';
import { formatShortDate, generateVetReport, isSameDay } from '../lib/helpers';
import { PLUGIN_REGISTRY } from '../plugins/registry';

interface StatsViewProps {
  cat: CatProfile;
  records: CatRecord[];
  recordTypes: RecordTypeDefinition[];
  enabledPlugins: string[];
  onQuickAdd: (typeId: string, payload: Record<string, string | number | boolean>) => void;
}

export const StatsView: React.FC<StatsViewProps> = ({
  cat,
  records,
  recordTypes,
  enabledPlugins,
  onQuickAdd,
}) => {
  const [showReport, setShowReport] = useState(false);
  const [copied, setCopied] = useState(false);

  // 近 7 天饮水量柱状图数据
  const water7Days = useMemo(() => {
    const list: Array<{ label: string; ml: number; isToday: boolean }> = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      const ml = records
        .filter((r) => r.typeId === 'water' && isSameDay(new Date(r.timestamp), d))
        .reduce((sum, r) => sum + (Number(r.payload.amount) || 0), 0);
      list.push({ label: formatShortDate(d), ml, isToday: i === 0 });
    }
    return list;
  }, [records]);

  const maxWater = Math.max(cat.dailyWaterGoalMl || 180, ...water7Days.map((d) => d.ml), 100);

  // 体重折线数据
  const weightPoints = useMemo(() => {
    return records
      .filter((r) => r.typeId === 'weight' && Number(r.payload.kg) > 0)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
      .slice(-8)
      .map((r) => ({
        label: formatShortDate(new Date(r.timestamp)),
        kg: Number(r.payload.kg),
      }));
  }, [records]);

  const vetReportText = useMemo(
    () => generateVetReport(cat, records, recordTypes, 14),
    [cat, records, recordTypes]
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

  const statsPlugins = PLUGIN_REGISTRY.filter(
    (p) => p.placement === 'stats' && enabledPlugins.includes(p.id)
  );

  // 折线坐标
  const renderWeightChart = () => {
    if (weightPoints.length < 2) {
      return (
        <p className="py-6 text-center text-xs text-stone-400">
          至少记录 2 次体重后将自动绘制变化曲线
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
      {/* 近 7 天饮水量柱状图 */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-stone-800">💧 近 7 天饮水量 (ml)</h3>
          <span className="text-[11px] text-sky-600 font-medium">
            目标 {cat.dailyWaterGoalMl}ml/天
          </span>
        </div>
        <div className="relative pt-4">
          {/* 目标虚线 */}
          <div
            className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-sky-300/80"
            style={{
              bottom: `${24 + Math.min(100, (cat.dailyWaterGoalMl / maxWater) * 100) * 1.05}px`,
            }}
          />
          <div className="grid grid-cols-7 gap-2 items-end h-32">
            {water7Days.map((day) => {
              const hPct = Math.max(4, Math.round((day.ml / maxWater) * 100));
              const reached = day.ml >= cat.dailyWaterGoalMl;
              return (
                <div key={day.label} className="flex flex-col items-center justify-end h-full">
                  <span className="mb-1 text-[10px] font-medium text-stone-500">
                    {day.ml > 0 ? day.ml : ''}
                  </span>
                  <div className="w-full flex items-end justify-center h-[105px]">
                    <div
                      className={`w-6 rounded-t-xl transition-all ${
                        reached
                          ? 'bg-gradient-to-t from-sky-500 to-cyan-400'
                          : day.isToday
                          ? 'bg-sky-300'
                          : 'bg-stone-200'
                      }`}
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                  <span
                    className={`mt-1.5 text-[10px] ${
                      day.isToday ? 'font-bold text-sky-600' : 'text-stone-400'
                    }`}
                  >
                    {day.isToday ? '今天' : day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 体重趋势 */}
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-bold text-stone-800">⚖️ 体重变化趋势 (kg)</h3>
          <span className="text-[11px] text-stone-400">最近 {weightPoints.length} 次</span>
        </div>
        {renderWeightChart()}
      </div>

      {/* 统计页插件位（如罐头红黑榜） */}
      {statsPlugins.map((plugin) => (
        <div key={plugin.id}>
          {plugin.render({ cat, records, recordTypes, onQuickAdd })}
        </div>
      ))}

      {/* 一键生成就医健康摘要 */}
      <div className="rounded-3xl bg-gradient-to-br from-orange-50 to-amber-50/70 border border-orange-100 p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-stone-800 flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-orange-500" />
              <span>14 天就医健康摘要</span>
            </h3>
            <p className="mt-0.5 text-xs text-stone-500">
              去宠物医院前一键汇总饮水、体重、驱虫与异常排便记录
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

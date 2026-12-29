import React from 'react';
import { CatProfile, CatRecord, FoodProduct, RecordTypeDefinition } from '../types';
import { computeDayHydration, getEffectiveWaterGoal } from '../lib/hydration';

export interface PluginContext {
  cat: CatProfile;
  records: CatRecord[];
  recordTypes: RecordTypeDefinition[];
  foodCatalog?: FoodProduct[];
  onQuickAdd: (typeId: string, payload: Record<string, string | number | boolean>) => void;
}

export interface CustomWidgetPlugin {
  id: string;
  name: string;
  description: string;
  placement: 'home' | 'stats';
  render: (ctx: PluginContext) => React.ReactNode;
}

/**
 * 插件 1：今日饮水目标进度卡片（自动按体重 50ml/kg 算目标 + 自动计入食物含水量）
 */
const WaterGoalPlugin: CustomWidgetPlugin = {
  id: 'water-goal-ring',
  name: '饮水达标助手',
  description: '按体重 50ml/kg 计算目标，自动汇总主动喝水与罐头/猫粮含水量',
  placement: 'home',
  render: ({ cat, records, foodCatalog = [], onQuickAdd }) => {
    const today = new Date();
    const { directWaterMl, foodWaterMl, totalMl } = computeDayHydration(
      records,
      today,
      foodCatalog
    );
    const { goalMl, isAuto, weightKg } = getEffectiveWaterGoal(cat, records);
    const pct = Math.min(100, Math.round((totalMl / goalMl) * 100));
    const remaining = Math.max(0, goalMl - totalMl);

    return (
      <div className="rounded-3xl bg-gradient-to-br from-sky-50 to-cyan-50/70 border border-sky-100 p-4 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap text-xs font-medium text-sky-700">
              <span>💧 今日总饮水</span>
              <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] text-sky-600">
                {pct}%
              </span>
              {isAuto && weightKg && (
                <span className="rounded-full bg-sky-100/80 px-2 py-0.5 text-[10px] text-sky-700">
                  {weightKg}kg×50
                </span>
              )}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-stone-900">{totalMl}</span>
              <span className="text-xs text-stone-500">/ {goalMl} ml</span>
            </div>
            <p className="mt-0.5 text-[11px] text-stone-500">
              主动喝水 {directWaterMl}ml · 食物含水 {foodWaterMl}ml
            </p>
            <p className="mt-0.5 text-[11px] text-sky-700/80">
              {remaining === 0 ? '今天水分摄入已达标，真棒！' : `距离目标还差 ${remaining} ml`}
            </p>
          </div>
          <div className="flex flex-col gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onQuickAdd('water', { amount: 30, method: '饮水机' })}
              className="rounded-2xl bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white active:scale-95 transition shadow-xs"
            >
              +30ml
            </button>
            <button
              type="button"
              onClick={() => onQuickAdd('water', { amount: 50, method: '骗水罐头' })}
              className="rounded-2xl bg-white px-3 py-1.5 text-xs font-semibold text-sky-700 border border-sky-200 active:scale-95 transition"
            >
              +50ml 骗水
            </button>
          </div>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/90">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  },
};

/**
 * 插件 2：罐头 / 口粮适口性红黑榜
 */
const FoodLeaderboardPlugin: CustomWidgetPlugin = {
  id: 'food-leaderboard',
  name: '罐头适口性红黑榜',
  description: '在统计页自动汇总吃过的品牌评分，避免踩雷回购',
  placement: 'stats',
  render: ({ records }) => {
    const map = new Map<string, { total: number; count: number }>();
    for (const r of records) {
      if (r.typeId !== 'food') continue;
      const brand = String(r.payload.brand || '').trim();
      const rating = Number(r.payload.rating);
      if (!brand || !rating) continue;
      const cur = map.get(brand) ?? { total: 0, count: 0 };
      cur.total += rating;
      cur.count += 1;
      map.set(brand, cur);
    }

    const list = Array.from(map.entries())
      .map(([brand, stats]) => ({
        brand,
        avg: Number((stats.total / stats.count).toFixed(1)),
        count: stats.count,
      }))
      .sort((a, b) => b.avg - a.avg);

    return (
      <div className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-stone-800">🏆 罐头/口粮适口性榜</h3>
          <span className="text-[11px] text-stone-400">插件 · 自动汇总</span>
        </div>
        {list.length === 0 ? (
          <p className="text-xs text-stone-400 py-3 text-center">
            记录饮食时填写「品牌/口味」和星级，就会自动生成红黑榜
          </p>
        ) : (
          <div className="space-y-2">
            {list.map((item) => {
              const isGood = item.avg >= 4;
              const isBad = item.avg <= 2.5;
              return (
                <div
                  key={item.brand}
                  className="flex items-center justify-between rounded-2xl bg-stone-50 px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                        isGood
                          ? 'bg-emerald-100 text-emerald-700'
                          : isBad
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {isGood ? '爱吃' : isBad ? '避雷' : '一般'}
                    </span>
                    <span className="text-sm font-medium text-stone-800 truncate">
                      {item.brand}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-xs text-stone-500">
                    <span className="font-semibold text-amber-500">★ {item.avg}</span>
                    <span>({item.count}次)</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  },
};

/**
 * 在这里注册任意新定制的代码级插件，无需改动核心页面结构
 */
export const PLUGIN_REGISTRY: CustomWidgetPlugin[] = [
  WaterGoalPlugin,
  FoodLeaderboardPlugin,
];

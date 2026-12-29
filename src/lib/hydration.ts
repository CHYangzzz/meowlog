import { CatProfile, CatRecord, FoodCategory, FoodProduct } from '../types';
import { isSameDay } from './helpers';

export const WATER_ML_PER_KG = 50;

export const DEFAULT_MOISTURE_PCT: Record<FoodCategory, number> = {
  主粮: 10,
  主食罐: 78,
  冻干: 5,
  '鲜肉/煮鸡胸': 72,
  零食猫条: 82,
};

export function getDefaultMoistureForType(foodType?: string): number {
  if (!foodType) return 10;
  return (DEFAULT_MOISTURE_PCT as Record<string, number>)[foodType] ?? 10;
}

export function getLatestWeightKg(records: CatRecord[]): number | null {
  const latest = records
    .filter((r) => r.typeId === 'weight' && Number(r.payload.kg) > 0)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
  return latest ? Number(latest.payload.kg) : null;
}

/**
 * 计算每日饮水目标（默认按最新体重 × 50ml/kg；无体重或手动关闭自动模式时采用档案设定值）
 */
export function getEffectiveWaterGoal(
  cat: CatProfile,
  records: CatRecord[]
): { goalMl: number; isAuto: boolean; weightKg: number | null } {
  const weightKg = getLatestWeightKg(records);
  const autoEnabled = cat.autoWaterGoal !== false;
  if (autoEnabled && weightKg !== null && weightKg > 0) {
    return {
      goalMl: Math.max(30, Math.round(weightKg * WATER_ML_PER_KG)),
      isAuto: true,
      weightKg,
    };
  }
  return {
    goalMl: Math.max(30, cat.dailyWaterGoalMl || 180),
    isAuto: false,
    weightKg,
  };
}

/** 根据记录或食品库匹配该餐食物含水量百分比 */
export function getFoodMoisturePct(
  record: CatRecord,
  foodCatalog: FoodProduct[] = []
): number {
  if (record.typeId !== 'food') return 0;
  const direct = Number(record.payload.moisturePct);
  if (Number.isFinite(direct) && direct >= 0 && direct <= 100 && record.payload.moisturePct !== undefined && record.payload.moisturePct !== '') {
    return direct;
  }

  const foodId = String(record.payload.foodId || '');
  if (foodId) {
    const byId = foodCatalog.find((f) => f.id === foodId);
    if (byId) return byId.moisturePct;
  }

  const brand = String(record.payload.brand || '').trim().toLowerCase();
  if (brand) {
    const byName = foodCatalog.find(
      (f) =>
        f.name.toLowerCase() === brand ||
        (f.brand && `${f.brand} ${f.name}`.toLowerCase() === brand) ||
        brand.includes(f.name.toLowerCase()) ||
        f.name.toLowerCase().includes(brand)
    );
    if (byName) return byName.moisturePct;
  }

  return getDefaultMoistureForType(String(record.payload.foodType || ''));
}

/** 计算单条饮食记录折算出的饮水量 (ml) */
export function computeFoodWaterMl(
  record: CatRecord,
  foodCatalog: FoodProduct[] = []
): number {
  if (record.typeId !== 'food') return 0;
  const savedWater = Number(record.payload.waterMl);
  if (
    record.payload.waterMl !== undefined &&
    record.payload.waterMl !== '' &&
    Number.isFinite(savedWater) &&
    savedWater >= 0
  ) {
    return Math.round(savedWater);
  }
  const grams = Number(record.payload.amount) || 0;
  if (grams <= 0) return 0;
  const pct = getFoodMoisturePct(record, foodCatalog);
  return Math.round((grams * pct) / 100);
}

/** 汇总某一天的总饮水摄入 = 主动喝水 + 食物含水 */
export function computeDayHydration(
  records: CatRecord[],
  day: Date,
  foodCatalog: FoodProduct[] = []
): { directWaterMl: number; foodWaterMl: number; totalMl: number } {
  let directWaterMl = 0;
  let foodWaterMl = 0;
  for (const r of records) {
    if (!isSameDay(new Date(r.timestamp), day)) continue;
    if (r.typeId === 'water') {
      directWaterMl += Number(r.payload.amount) || 0;
    } else if (r.typeId === 'food') {
      foodWaterMl += computeFoodWaterMl(r, foodCatalog);
    }
  }
  directWaterMl = Math.round(directWaterMl);
  foodWaterMl = Math.round(foodWaterMl);
  return {
    directWaterMl,
    foodWaterMl,
    totalMl: directWaterMl + foodWaterMl,
  };
}

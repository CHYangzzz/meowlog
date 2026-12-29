import { AiConfig, CatProfile, CatRecord, FoodProduct, RecordTypeDefinition } from '../types';
import { computeReminders, getCatAgeLabel, isSameDay } from './helpers';
import { computeDayHydration, getEffectiveWaterGoal } from './hydration';

const AI_CONFIG_KEY = 'meowlog_ai_config_v1';

export function loadAiConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY);
    if (!raw) return { endpoint: '', apiKey: '', model: 'gpt-4o-mini' };
    const parsed = JSON.parse(raw) as Partial<AiConfig>;
    return {
      endpoint: parsed.endpoint ?? '',
      apiKey: parsed.apiKey ?? '',
      model: parsed.model ?? 'gpt-4o-mini',
    };
  } catch {
    return { endpoint: '', apiKey: '', model: 'gpt-4o-mini' };
  }
}

export function saveAiConfig(cfg: AiConfig): void {
  try {
    localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export interface InsightBlock {
  emoji: string;
  title: string;
  level: 'good' | 'info' | 'warn';
  detail: string;
}

export interface TrendAnalysisResult {
  score: number;
  headline: string;
  summary: string;
  blocks: InsightBlock[];
  recommendations: string[];
  source: 'local' | 'llm';
  generatedAt: string;
}

function getAgeMonths(birthday?: string): number | null {
  if (!birthday) return null;
  const birth = new Date(birthday);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  return Math.max(
    0,
    (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth())
  );
}

function sumDailyValues(
  records: CatRecord[],
  typeId: string,
  fieldKey: string,
  days: number
): number[] {
  const out: number[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(today.getDate() - i);
    const val = records
      .filter((r) => r.typeId === typeId && isSameDay(new Date(r.timestamp), d))
      .reduce((s, r) => s + (Number(r.payload[fieldKey]) || 0), 0);
    out.push(val);
  }
  return out;
}

function calcTrendPct(series: number[]): number | null {
  const nonZero = series.filter((v) => v > 0);
  if (nonZero.length < 2) return null;
  const mid = Math.floor(series.length / 2);
  const firstHalf = series.slice(0, mid).filter((v) => v > 0);
  const secondHalf = series.slice(mid).filter((v) => v > 0);
  if (!firstHalf.length || !secondHalf.length) return null;
  const avg1 = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
  const avg2 = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
  if (avg1 <= 0) return null;
  return Math.round(((avg2 - avg1) / avg1) * 100);
}

/**
 * 本地零配置智能健康趋势分析引擎（结合幼猫/成猫月龄、性别、饮水、饮食、体重增速、排便异常与提醒）
 */
export function runLocalTrendAnalysis(
  cat: CatProfile,
  records: CatRecord[],
  recordTypes: RecordTypeDefinition[],
  days: number,
  foodCatalog: FoodProduct[] = []
): TrendAnalysisResult {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const recent = records.filter((r) => new Date(r.timestamp) >= cutoff);
  const ageMonths = getAgeMonths(cat.birthday);
  const isKitten = ageMonths !== null && ageMonths < 12;
  const genderLabel =
    cat.gender === 'boy' ? '弟弟' : cat.gender === 'girl' ? '妹妹' : '';

  const blocks: InsightBlock[] = [];
  const recommendations: string[] = [];
  let score = 92;

  // 1. 总饮水分析（主动喝水 + 食物含水，目标按体重 50ml/kg 自动算）
  const waterSeries: number[] = [];
  const todayRef = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(todayRef.getDate() - i);
    waterSeries.push(computeDayHydration(records, d, foodCatalog).totalMl);
  }
  const waterActiveDays = waterSeries.filter((v) => v > 0);
  const { goalMl: waterGoal, isAuto: autoGoal, weightKg } = getEffectiveWaterGoal(cat, records);
  if (waterActiveDays.length === 0) {
    blocks.push({
      emoji: '💧',
      title: '饮水数据较少',
      level: 'info',
      detail: `近 ${days} 天暂无饮水或喂食含水记录（目标 ${waterGoal}ml/天${
        autoGoal && weightKg ? `，按 ${weightKg}kg×50ml 计算` : ''
      }）。建议顺手打卡，积累 3 天以上就能精准分析趋势。`,
    });
    recommendations.push('每天记录饮水与喂食克数，系统会自动把罐头/猫粮含水量算进每日总补水');
    score -= 4;
  } else {
    const avgWater = Math.round(
      waterActiveDays.reduce((a, b) => a + b, 0) / waterActiveDays.length
    );
    const goalDays = waterActiveDays.filter((v) => v >= waterGoal).length;
    const trend = calcTrendPct(waterSeries);
    const pctOfGoal = Math.round((avgWater / waterGoal) * 100);
    const trendText =
      trend === null
        ? ''
        : trend >= 10
        ? `，较前期上升 ${trend}%`
        : trend <= -10
        ? `，较前期下降 ${Math.abs(trend)}%`
        : '，整体平稳';

    if (pctOfGoal >= 85) {
      blocks.push({
        emoji: '💧',
        title: `总饮水表现优秀（日均 ${avgWater}ml / 目标 ${waterGoal}ml）`,
        level: 'good',
        detail: `已含主动喝水与食物含水；统计 ${waterActiveDays.length} 天中达标 ${goalDays} 天（占目标 ${pctOfGoal}%${trendText}）。`,
      });
    } else {
      blocks.push({
        emoji: '💧',
        title: `总饮水略偏低（日均 ${avgWater}ml / 目标 ${waterGoal}ml）`,
        level: 'warn',
        detail: `含食物水分后约为目标的 ${pctOfGoal}%${trendText}${
          autoGoal && weightKg ? `（按体重 ${weightKg}kg × 50ml/kg 核算）` : ''
        }。猫咪长期缺水容易引发泌尿问题。`,
      });
      recommendations.push(
        `可提高高含水主食罐比例，或在罐头里加 15–30ml 温水骗水`
      );
      score -= 8;
    }
  }

  // 2. 饮食分析
  const foodSeries = sumDailyValues(records, 'food', 'amount', days);
  const foodRecs = recent.filter((r) => r.typeId === 'food');
  const foodActiveDays = foodSeries.filter((v) => v > 0);
  if (foodRecs.length === 0) {
    blocks.push({
      emoji: '🍖',
      title: '饮食记录待补充',
      level: 'info',
      detail: `近 ${days} 天暂无饮食记录。记录克数和品牌星级后，可自动跟踪食量波动与适口性偏好。`,
    });
    score -= 4;
  } else {
    const avgFood = Math.round(
      foodActiveDays.reduce((a, b) => a + b, 0) / Math.max(1, foodActiveDays.length)
    );
    const avgMeals = (foodRecs.length / Math.max(1, foodActiveDays.length)).toFixed(1);
    const trend = calcTrendPct(foodSeries);
    const leftoverCount = foodRecs.filter((r) => r.payload.finished === false).length;
    const trendText =
      trend === null
        ? ''
        : trend >= 12
        ? `，食量呈上升趋势 (+${trend}%)`
        : trend <= -15
        ? `，近期食量有所回落 (${trend}%)`
        : '，进食节奏稳定';

    blocks.push({
      emoji: '🍖',
      title: `日均进食约 ${avgFood}g（约 ${avgMeals} 餐/天）`,
      level: trend !== null && trend <= -20 ? 'warn' : 'good',
      detail: `近 ${days} 天共喂食 ${foodRecs.length} 次${trendText}${
        leftoverCount > 0 ? `；其中有 ${leftoverCount} 次未光盘` : '，几乎每餐光盘'
      }。`,
    });

    if (isKitten && Number(avgMeals) < 3) {
      recommendations.push(
        `${cat.name}还是 ${getCatAgeLabel(cat.birthday)} 的幼猫，建议少食多餐（每天 3–4 餐）更利于肠胃消化`
      );
    }
    if (trend !== null && trend <= -20) {
      recommendations.push('近期食量明显下滑，留意是否换粮不适应、口腔不适或应激反应');
      score -= 8;
    }
  }

  // 3. 体重趋势分析
  const weights = records
    .filter((r) => r.typeId === 'weight' && Number(r.payload.kg) > 0)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  if (weights.length === 0) {
    blocks.push({
      emoji: '⚖️',
      title: '建议建立体重基线',
      level: 'info',
      detail: isKitten
        ? '幼猫成长期体重变化很快，建议每周称重 1 次，这是判断营养吸收最直观的指标。'
        : '建议每 2 周称重 1 次，及时察觉隐性消瘦或超重。',
    });
    recommendations.push(isKitten ? '本周给小猫称一次体重，建立成长曲线起点' : '每两周定期称重记录');
  } else if (weights.length === 1) {
    const latestKg = Number(weights[0].payload.kg);
    blocks.push({
      emoji: '⚖️',
      title: `当前体重 ${latestKg} kg`,
      level: 'info',
      detail: '已建立首条体重基线，再记录 1–2 次即可计算增重速率和成长曲线。',
    });
  } else {
    const first = weights[Math.max(0, weights.length - 6)];
    const last = weights[weights.length - 1];
    const diffKg = Number((Number(last.payload.kg) - Number(first.payload.kg)).toFixed(2));
    const spanDays = Math.max(
      1,
      (new Date(last.timestamp).getTime() - new Date(first.timestamp).getTime()) / 86400000
    );
    const weeklyGrams = Math.round((diffKg * 1000 * 7) / spanDays);

    if (isKitten && diffKg < 0) {
      blocks.push({
        emoji: '⚖️',
        title: `幼猫体重下降 ${Math.abs(diffKg)}kg（当前 ${last.payload.kg}kg）`,
        level: 'warn',
        detail: '幼猫期体重通常应持续稳步上升，若连续称重下降请检查驱虫、进食量或排便情况。',
      });
      recommendations.push('幼猫体重回落需重点观察精神、食欲与便便，必要时咨询宠物医生');
      score -= 12;
    } else {
      blocks.push({
        emoji: '⚖️',
        title: `体重 ${diffKg >= 0 ? '+' : ''}${diffKg}kg（当前 ${last.payload.kg}kg）`,
        level: 'good',
        detail: `跨度 ${Math.round(spanDays)} 天，折合每周变化约 ${
          weeklyGrams >= 0 ? '+' : ''
        }${weeklyGrams}g${isKitten ? '（幼猫健康成长期通常为每周 +80~120g）' : ''}。`,
      });
    }
  }

  // 4. 排便 / 健康异常预警
  const litterRecs = recent.filter((r) => r.typeId === 'litter');
  const abnormal = litterRecs.filter(
    (r) => r.payload.stool && r.payload.stool !== '正常成型'
  );
  if (abnormal.length > 0) {
    const kinds = Array.from(new Set(abnormal.map((r) => String(r.payload.stool)))).join('、');
    blocks.push({
      emoji: '💩',
      title: `近 ${days} 天出现 ${abnormal.length} 次异常（${kinds}）`,
      level: abnormal.length >= 2 ? 'warn' : 'info',
      detail: `共记录 ${litterRecs.length} 次排便/状态，其中异常 ${abnormal.length} 次。若连续 2 天以上拉稀或频繁呕吐，建议带上本页「14 天就医摘要」去医院。`,
    });
    recommendations.push('异常期间可暂停新零食/换粮，必要时适量补充宠物益生菌并观察饮水');
    score -= abnormal.length >= 2 ? 12 : 5;
  } else if (litterRecs.length > 0) {
    blocks.push({
      emoji: '💩',
      title: `肠胃状态稳定（${litterRecs.length} 次全正常）`,
      level: 'good',
      detail: `近 ${days} 天记录的排便与状态均为正常成型，消化吸收良好。`,
    });
  }

  // 5. 周期护理提醒检查
  const reminders = computeReminders(records, recordTypes);
  const dueSoon = reminders.filter((r) => r.lastRecord && r.daysLeft <= 5);
  if (dueSoon.length > 0) {
    const names = dueSoon
      .map((r) => `${r.type.name}(${r.daysLeft <= 0 ? '已到期' : `${r.daysLeft}天后`})`)
      .join('、');
    blocks.push({
      emoji: '🔔',
      title: `近期护理提醒：${names}`,
      level: 'info',
      detail: '按时驱虫与护理能有效预防寄生虫和应激问题，完成后在首页一键打卡即可自动顺延。',
    });
  }

  // 针对未绝育幼猫/成猫的贴心提示
  if (ageMonths !== null && ageMonths >= 5 && ageMonths <= 10 && !cat.neutered) {
    recommendations.push(
      `${cat.name}${genderLabel ? `（${genderLabel}）` : ''}已到 ${ageMonths} 个月龄，可提前向宠物医生咨询绝育最佳窗口期`
    );
  }

  if (recommendations.length === 0) {
    recommendations.push('继续保持当前饮食、饮水与定期称重习惯，记录越完整趋势越精准 🐾');
  }

  const clampedScore = Math.max(55, Math.min(99, score));
  const headline =
    recent.length === 0
      ? `${cat.name}近 ${days} 天刚开始记录，快来打卡积累成长曲线吧`
      : clampedScore >= 88
      ? `${cat.name}${genderLabel ? `（${genderLabel}）` : ''}近 ${days} 天整体状态很棒！`
      : clampedScore >= 76
      ? `${cat.name}近 ${days} 天整体平稳，有几项小细节值得关注`
      : `${cat.name}近 ${days} 天出现需要留意的健康波动，建议重点观察`;

  const summary = `基于近 ${days} 天共 ${recent.length} 条记录生成的智能评估（${
    cat.breed || '小猫'
  }${cat.birthday ? ` · ${getCatAgeLabel(cat.birthday)}` : ''}${
    genderLabel ? ` · ${genderLabel}` : ''
  }）。`;

  return {
    score: clampedScore,
    headline,
    summary,
    blocks,
    recommendations,
    source: 'local',
    generatedAt: new Date().toISOString(),
  };
}

/**
 * 可选：调用用户自定义 OpenAI 兼容大模型（DeepSeek / 通义千问 / GPT 等）生成更深入的个性化分析
 */
export async function runLlmTrendAnalysis(
  localResult: TrendAnalysisResult,
  cat: CatProfile,
  records: CatRecord[],
  days: number,
  config: AiConfig
): Promise<TrendAnalysisResult> {
  const endpoint = config.endpoint.trim().replace(/\/+$/, '');
  if (!endpoint || !config.apiKey.trim()) {
    return localResult;
  }

  const url = endpoint.endsWith('/chat/completions')
    ? endpoint
    : `${endpoint}/chat/completions`;

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const recent = records
    .filter((r) => new Date(r.timestamp) >= cutoff)
    .slice(0, 60)
    .map((r) => ({
      time: r.timestamp.slice(0, 16),
      type: r.typeId,
      data: r.payload,
      note: r.note,
    }));

  const prompt = `你是一位温柔专业的宠物健康顾问。请根据以下小猫近 ${days} 天的记录数据，给出中文趋势分析与护理建议。
小猫档案：名字=${cat.name}，性别=${cat.gender === 'boy' ? '公猫(弟弟)' : cat.gender === 'girl' ? '母猫(妹妹)' : '未知'}，绝育=${cat.neutered ? '已绝育' : '未绝育/未知'}，品种=${cat.breed || '未知'}，年龄=${getCatAgeLabel(cat.birthday) || '未知'}，每日饮水目标=${cat.dailyWaterGoalMl}ml。
本地统计初评：${localResult.headline}；要点：${localResult.blocks.map((b) => `${b.title}:${b.detail}`).join(' | ')}
近期明细(JSON)：${JSON.stringify(recent)}

请严格返回 JSON（不要 markdown 代码块），格式：
{"headline":"一句温暖总评","summary":"2-3句整体趋势解读","recommendations":["建议1","建议2","建议3"]}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: config.model.trim() || 'gpt-4o-mini',
      temperature: 0.5,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) {
    throw new Error(`AI 接口调用失败 (${res.status})`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim() || '';
  const jsonText = content.replace(/^```json\s*|\s*```$/g, '').trim();
  const parsed = JSON.parse(jsonText) as {
    headline?: string;
    summary?: string;
    recommendations?: string[];
  };

  return {
    ...localResult,
    headline: parsed.headline || localResult.headline,
    summary: parsed.summary || localResult.summary,
    recommendations:
      Array.isArray(parsed.recommendations) && parsed.recommendations.length
        ? parsed.recommendations
        : localResult.recommendations,
    source: 'llm',
    generatedAt: new Date().toISOString(),
  };
}

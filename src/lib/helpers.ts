import { CatProfile, CatRecord, FoodProduct, RecordTypeDefinition, ReminderItem } from '../types';
import { computeFoodWaterMl, getEffectiveWaterGoal } from './hydration';

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDateHeading(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (isSameDay(d, today)) return '今天';
  if (isSameDay(d, yesterday)) return '昨天';
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function formatShortDate(d: Date): string {
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function getCatAgeLabel(birthday?: string, refDate?: Date): string {
  if (!birthday) return '';
  const birth = new Date(birthday);
  if (Number.isNaN(birth.getTime())) return '';
  const now = refDate ?? new Date();
  const diffDays = Math.floor((now.getTime() - birth.getTime()) / 86400000);
  if (diffDays < 0) return '';
  if (diffDays < 30) return `${Math.max(1, diffDays)}天大`;
  const months =
    (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
  if (months < 1) return `${diffDays}天大`;
  if (months < 12) return `${months}个月`;
  const years = Math.floor(months / 12);
  const rem = months % 12;
  return rem ? `${years}岁${rem}个月` : `${years}岁`;
}

export function getGenderLabel(gender?: 'boy' | 'girl', neutered?: boolean): string {
  if (!gender) return neutered ? '已绝育' : '';
  const base = gender === 'boy' ? '♂ 弟弟' : '♀ 妹妹';
  return neutered ? `${base} · 已绝育` : base;
}

/** 计算动态周期提醒（基于最近一次完成记录的时间自动顺延） */
export function computeReminders(
  catRecords: CatRecord[],
  recordTypes: RecordTypeDefinition[]
): ReminderItem[] {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const items: ReminderItem[] = [];

  for (const type of recordTypes) {
    if (!type.enabled || !type.cycleDays || type.cycleDays <= 0) continue;
    const latest = catRecords
      .filter((r) => r.typeId === type.id)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];

    const baseDate = latest ? new Date(latest.timestamp) : now;
    const nextDue = new Date(baseDate);
    nextDue.setDate(nextDue.getDate() + (latest ? type.cycleDays : 0));

    const dueStart = new Date(nextDue.getFullYear(), nextDue.getMonth(), nextDue.getDate()).getTime();
    const daysLeft = Math.round((dueStart - startOfToday) / (24 * 60 * 60 * 1000));

    items.push({
      type,
      lastRecord: latest,
      nextDueDate: nextDue,
      daysLeft,
    });
  }

  return items.sort((a, b) => a.daysLeft - b.daysLeft);
}

/** 将一条记录的 payload 格式化成易读摘要 */
export function formatRecordSummary(
  record: CatRecord,
  type?: RecordTypeDefinition,
  foodCatalog: FoodProduct[] = []
): string[] {
  if (!type) return [];
  const tags: string[] = [];
  for (const field of type.fields) {
    const val = record.payload[field.key];
    if (val === undefined || val === '' || val === null) continue;
    if (field.type === 'number') {
      tags.push(`${val}${field.unit ?? ''}`);
    } else if (field.type === 'rating') {
      tags.push(`${'★'.repeat(Number(val))}`);
    } else if (field.type === 'boolean') {
      tags.push(`${field.label}: ${val ? '是' : '否'}`);
    } else {
      tags.push(String(val));
    }
  }
  if (record.typeId === 'food') {
    const foodWater = computeFoodWaterMl(record, foodCatalog);
    if (foodWater > 0) {
      tags.push(`💧含水+${foodWater}ml`);
    }
  }
  return tags;
}

/** 生成给宠物医生看的 N 天健康摘要 */
export function generateVetReport(
  cat: CatProfile,
  catRecords: CatRecord[],
  recordTypes: RecordTypeDefinition[],
  days = 14,
  foodCatalog: FoodProduct[] = []
): string {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const recent = catRecords
    .filter((r) => new Date(r.timestamp) >= cutoff)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const waterRecs = recent.filter((r) => r.typeId === 'water');
  const foodRecs = recent.filter((r) => r.typeId === 'food');
  const totalDirectWater = waterRecs.reduce((sum, r) => sum + (Number(r.payload.amount) || 0), 0);
  const totalFoodWater = foodRecs.reduce((sum, r) => sum + computeFoodWaterMl(r, foodCatalog), 0);
  const activeHydrationDays =
    new Set([...waterRecs, ...foodRecs].map((r) => new Date(r.timestamp).toDateString())).size || 1;
  const avgTotalWater = Math.round((totalDirectWater + totalFoodWater) / activeHydrationDays);
  const { goalMl, isAuto } = getEffectiveWaterGoal(cat, catRecords);

  const weights = catRecords
    .filter((r) => r.typeId === 'weight')
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  const latestWeight = weights[0]?.payload.kg;

  const abnormalLitter = recent.filter(
    (r) =>
      r.typeId === 'litter' &&
      r.payload.stool &&
      r.payload.stool !== '正常成型'
  );

  const lastDeworm = catRecords
    .filter((r) => r.typeId === 'deworming')
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];

  const typeMap = new Map(recordTypes.map((t) => [t.id, t]));

  const lines = [
    `【${cat.name} · 近 ${days} 天健康档案】`,
    `性别：${getGenderLabel(cat.gender, cat.neutered) || '未填写'} | 品种：${cat.breed || '未填写'} | 年龄：${getCatAgeLabel(cat.birthday) || '未填写'} | 最近体重：${latestWeight ? `${latestWeight}kg` : '暂无'}`,
    `日均总饮水：约 ${avgTotalWater}ml（目标 ${goalMl}ml${isAuto ? '，按50ml/kg自动计算' : ''}；含主动喝水与食物含水）`,
    `最近驱虫：${
      lastDeworm
        ? `${new Date(lastDeworm.timestamp).toLocaleDateString('zh-CN')}（${lastDeworm.payload.scope ?? ''} ${lastDeworm.payload.medicine ?? ''}）`
        : '暂无记录'
    }`,
    `排便/呕吐异常：${abnormalLitter.length} 次`,
  ];

  if (abnormalLitter.length > 0) {
    lines.push('--- 异常明细 ---');
    for (const r of abnormalLitter) {
      const d = new Date(r.timestamp);
      lines.push(
        `• ${d.getMonth() + 1}/${d.getDate()} ${formatTime(r.timestamp)}：${r.payload.stool}（尿团:${r.payload.urine ?? '-'}）${r.note ? ` - ${r.note}` : ''}`
      );
    }
  }

  lines.push(`--- 最近 8 条关键记录 ---`);
  for (const r of recent.slice(0, 8)) {
    const t = typeMap.get(r.typeId);
    const d = new Date(r.timestamp);
    const summary = formatRecordSummary(r, t).join(' · ');
    lines.push(
      `• ${d.getMonth() + 1}/${d.getDate()} ${formatTime(r.timestamp)} ${t?.name ?? r.typeId}：${summary}${r.note ? `（${r.note}）` : ''}`
    );
  }

  return lines.join('\n');
}

/** 压缩拍照图片为小体积 DataURL（使用 ObjectURL 降低 iPhone 48MP 大图内存占用） */
export function compressImageFile(file: File, maxDim = 720): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    const cleanup = () => URL.revokeObjectURL(objectUrl);

    img.onerror = () => {
      cleanup();
      reject(new Error('解析图片失败'));
    };
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const scale = Math.min(1, maxDim / Math.max(w, h, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          return reject(new Error('Canvas 不可用'));
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const out = canvas.toDataURL('image/jpeg', 0.78);
        cleanup();
        resolve(out);
      } catch (err) {
        cleanup();
        reject(err instanceof Error ? err : new Error('压缩图片失败'));
      }
    };
    img.src = objectUrl;
  });
}

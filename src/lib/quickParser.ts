import { CatRecord, RecordTypeDefinition } from '../types';

export interface ParsedQuickEntry {
  typeId: string;
  payload: Record<string, string | number | boolean>;
  note?: string;
  summary: string;
}

/**
 * 本地一句话速记解析器（零延迟、免 API Key）
 * 示例：
 * - "喝了 45ml 骗水"
 * - "喂了 80g 巅峰牛肉罐 5星"
 * - "外驱 大宠爱"
 * - "称重 4.4kg"
 * - "便便有点软"
 * - 也支持匹配任意自定义记录类型的名称（如 "剪指甲 很配合"）
 */
export function parseQuickText(
  input: string,
  recordTypes: RecordTypeDefinition[]
): ParsedQuickEntry | null {
  const text = input.trim();
  if (!text) return null;

  // 1. 喝水
  if (/喝|水|ml|毫升|饮水/i.test(text) && !/驱虫/.test(text)) {
    const mlMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:ml|毫升|m)?/i);
    const amount = mlMatch ? Math.round(Number(mlMatch[1])) : 30;
    let method = '饮水机';
    if (/骗水|罐头/.test(text)) method = '骗水罐头';
    else if (/碗/.test(text)) method = '水碗';
    else if (/针筒/.test(text)) method = '针筒喂水';
    return {
      typeId: 'water',
      payload: { amount, method },
      note: text,
      summary: `💧 喝水 ${amount}ml（${method}）`,
    };
  }

  // 2. 体重
  if (/体重|称重|斤|kg|公斤/i.test(text)) {
    const kgMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:kg|公斤)/i);
    const jinMatch = text.match(/(\d+(?:\.\d+)?)\s*斤/);
    const numMatch = text.match(/(\d+(?:\.\d+)?)/);
    let kg = 4.2;
    if (kgMatch) kg = Number(kgMatch[1]);
    else if (jinMatch) kg = Number((Number(jinMatch[1]) / 2).toFixed(2));
    else if (numMatch) kg = Number(numMatch[1]);
    return {
      typeId: 'weight',
      payload: { kg },
      note: text,
      summary: `⚖️ 体重 ${kg}kg`,
    };
  }

  // 3. 驱虫
  if (/驱虫|内驱|外驱|大宠爱|博来恩|海乐妙|爱沃克|福来恩/.test(text)) {
    let scope = '内外同驱';
    if (/外驱|体外/.test(text)) scope = '体外驱虫';
    else if (/内驱|体内/.test(text)) scope = '体内驱虫';
    const meds = ['大宠爱', '博来恩', '海乐妙', '爱沃克', '福来恩', '拜宠清', '超可信'];
    const foundMed = meds.find((m) => text.includes(m)) ?? '';
    return {
      typeId: 'deworming',
      payload: { scope, medicine: foundMed, adverse: /吐|流口水|过敏|不良/.test(text) },
      note: text,
      summary: `💊 ${scope}${foundMed ? ` · ${foundMed}` : ''}`,
    };
  }

  // 4. 排便/呕吐
  if (/便|拉稀|软便|屎|尿|吐|呕吐|毛球|便秘/.test(text)) {
    let stool = '正常成型';
    if (/拉稀|水便/.test(text)) stool = '拉稀';
    else if (/软/.test(text)) stool = '偏软';
    else if (/便秘|干/.test(text)) stool = '偏干/便秘';
    else if (/毛球/.test(text)) stool = '吐毛球';
    else if (/吐/.test(text)) stool = '呕吐未消化';

    let urine = '正常';
    if (/尿少|偏小|频繁/.test(text)) urine = '偏小/频繁';
    else if (/尿多|大/.test(text)) urine = '偏大';

    return {
      typeId: 'litter',
      payload: { stool, urine },
      note: text,
      summary: `💩 状态：${stool} · 尿团：${urine}`,
    };
  }

  // 5. 饮食
  if (/喂|吃|粮|罐|冻干|猫条|零食|鸡胸|肉|克|\dg\b/i.test(text)) {
    const gMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:g|克)/i);
    const amount = gMatch ? Math.round(Number(gMatch[1])) : 40;
    const starMatch = text.match(/([1-5])\s*(?:星|分)/);
    let rating = starMatch ? Number(starMatch[1]) : 5;
    if (/不爱吃|剩|嫌弃/.test(text) && !starMatch) rating = 2;

    let foodType = '主粮';
    if (/罐/.test(text)) foodType = '主食罐';
    else if (/冻干/.test(text)) foodType = '冻干';
    else if (/肉|鸡胸/.test(text)) foodType = '鲜肉/煮鸡胸';
    else if (/零食|猫条/.test(text)) foodType = '零食猫条';

    const brand = text
      .replace(/刚给|喂了|吃了|半罐|一罐|主食罐|猫粮|主粮|冻干|猫条|零食/g, ' ')
      .replace(/\d+(?:\.\d+)?\s*(?:g|克|星|分)/gi, ' ')
      .trim()
      .slice(0, 18);

    return {
      typeId: 'food',
      payload: {
        foodType,
        amount,
        brand,
        rating,
        finished: !/剩|没吃完|不爱/.test(text),
      },
      note: text,
      summary: `🍖 ${foodType} ${amount}g${brand ? ` · ${brand}` : ''} (${rating}⭐)`,
    };
  }

  // 6. 匹配用户自定义记录类型名称
  const matchedCustom = recordTypes.find((t) => t.enabled && text.includes(t.name));
  if (matchedCustom) {
    const payload: Record<string, string | number | boolean> = {};
    const numMatch = text.match(/(\d+(?:\.\d+)?)/);
    for (const field of matchedCustom.fields) {
      if (field.type === 'number' && numMatch && payload[field.key] === undefined) {
        payload[field.key] = Number(numMatch[1]);
      } else if (field.defaultValue !== undefined) {
        payload[field.key] = field.defaultValue;
      }
    }
    return {
      typeId: matchedCustom.id,
      payload,
      note: text,
      summary: `${matchedCustom.emoji} ${matchedCustom.name}`,
    };
  }

  return null;
}

export function buildRecordFromQuickEntry(
  catId: string,
  parsed: ParsedQuickEntry
): CatRecord {
  return {
    id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    catId,
    typeId: parsed.typeId,
    timestamp: new Date().toISOString(),
    payload: parsed.payload,
    note: parsed.note,
  };
}

import { CatRecord, RecordTypeDefinition } from '../types';

export interface ParsedQuickEntry {
  typeId: string;
  payload: Record<string, string | number | boolean>;
  note?: string;
  summary: string;
}

const CN_DIGIT: Record<string, number> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

function chineseIntToNumber(s: string): number | null {
  if (!s) return null;
  if (/^\d+$/.test(s)) return Number(s);
  let total = 0;
  let cur = 0;
  let matched = false;
  for (const ch of s) {
    if (ch in CN_DIGIT) {
      cur = CN_DIGIT[ch];
      matched = true;
    } else if (ch === '百') {
      total += (cur || 1) * 100;
      cur = 0;
      matched = true;
    } else if (ch === '十') {
      total += (cur || 1) * 10;
      cur = 0;
      matched = true;
    } else {
      return null;
    }
  }
  return matched ? total + cur : null;
}

/**
 * 将中文口语数字转换为阿拉伯数字，大幅提升语音速记识别准确率
 * 例如：「喝了五十毫升骗水」->「喝了50毫升骗水」、「四点三五公斤」->「4.35公斤」、「五星」->「5星」
 */
export function normalizeSpokenChinese(input: string): string {
  let out = input.trim();

  // 小数：如「四点三五」/「4点3」
  out = out.replace(
    /([零〇一二两三四五六七八九十百\d]+)点([零〇一二两三四五六七八九\d]+)/g,
    (_m, intPart: string, decPart: string) => {
      const iv = chineseIntToNumber(intPart);
      if (iv === null) return _m;
      const decDigits = decPart
        .split('')
        .map((c) => (c in CN_DIGIT ? String(CN_DIGIT[c]) : c))
        .join('');
      return `${iv}.${decDigits}`;
    }
  );

  // 整数：如「五十」「一百二十」「八十五」「两」「五」
  out = out.replace(
    /([一二两三四五六七八九]?百(?:[零〇]?[一二两三四五六七八九]十?[一二两三四五六七八九]?|十[一二两三四五六七八九]?)?|[一二两三四五六七八九]?十[一二两三四五六七八九]?|[一二两三四五六七八九])(?=\s*(?:ml|毫升|克|g|kg|公斤|斤|星|分|天|次|罐))/gi,
    (m) => {
      const val = chineseIntToNumber(m);
      return val !== null ? String(val) : m;
    }
  );

  // 常见口语份量：半罐 / 1罐
  if (/半罐/.test(out) && !/\d+\s*(?:g|克)/i.test(out)) {
    out = out.replace(/半罐/, '40克罐头');
  } else if (/1罐/.test(out) && !/\d+\s*(?:g|克)/i.test(out)) {
    out = out.replace(/1罐/, '85克罐头');
  }

  return out;
}

/**
 * 本地一句话 / 语音速记解析器（零延迟、免 API Key）
 * 示例：
 * - "喝了五十毫升骗水" / "喝了 45ml 骗水"
 * - "喂了八十克巅峰牛肉罐五星"
 * - "外驱 大宠爱"
 * - "称重四点四公斤" / "称重 4.4kg"
 * - "便便有点软"
 * - 也支持匹配任意自定义记录类型的名称（如 "剪指甲 很配合"）
 */
export function parseQuickText(
  input: string,
  recordTypes: RecordTypeDefinition[]
): ParsedQuickEntry | null {
  const raw = input.trim();
  if (!raw) return null;
  const text = normalizeSpokenChinese(raw);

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

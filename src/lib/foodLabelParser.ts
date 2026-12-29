import { AiConfig, FoodCategory, FoodProduct } from '../types';
import { compressImageFile } from './helpers';
import { getDefaultMoistureForType } from './hydration';

export interface ParsedFoodLabel {
  name: string;
  brand?: string;
  category: FoodCategory;
  moisturePct: number;
  proteinPct?: number;
  fatPct?: number;
  ingredients?: string;
  rawText?: string;
  source: 'vision' | 'ocr';
  previewDataUrl: string;
}

function clampPct(v: unknown): number | undefined {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100) return undefined;
  return Math.round(n * 10) / 10;
}

function inferCategory(text: string, moisturePct?: number): FoodCategory {
  if (/冻干|freeze[\s-]?dried/i.test(text)) return '冻干';
  if (/猫条|零食|肉泥|条/i.test(text)) return '零食猫条';
  if (/主食罐|罐头|湿粮|慕斯|汤罐|餐盒|wet\s*food|canned/i.test(text)) return '主食罐';
  if (/鲜肉|鸡胸|煮肉|生骨肉/i.test(text)) return '鲜肉/煮鸡胸';
  if (/干粮|猫粮|膨化|烘焙粮|全价.*粮|dry\s*food|kibble/i.test(text)) return '主粮';
  if (moisturePct !== undefined) {
    if (moisturePct >= 55) return '主食罐';
    if (moisturePct <= 7) return '冻干';
    return '主粮';
  }
  return '主食罐';
}

/** 从中英文成分表 OCR 文本中提取含水量、粗蛋白、粗脂肪、原料与品名 */
export function parseNutritionText(rawText: string): Omit<ParsedFoodLabel, 'source' | 'previewDataUrl'> {
  const compact = rawText.replace(/\r/g, '\n');
  const flat = compact.replace(/\s+/g, ' ');

  const moistureMatch =
    flat.match(/(?:水分|含水量|水份|moisture)\s*(?:含量)?\s*[≤<=:：≥>~-]?\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i) ??
    flat.match(/(\d{1,2}(?:\.\d{1,2})?)\s*%\s*(?:水分|含水量|moisture)/i);
  const proteinMatch = flat.match(
    /(?:粗蛋白质?|蛋白质?|crude\s*protein|protein)\s*[≥>=:：≤<~-]?\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i
  );
  const fatMatch = flat.match(
    /(?:粗脂肪|脂肪|crude\s*fat|fat)\s*[≥>=:：≤<~-]?\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i
  );
  const ingMatch = compact.match(
    /(?:原料组成|主要原料|配料表?|成分表?|ingredients)\s*[:：]?\s*([^\n]{6,180})/i
  );

  const parsedMoisture = moistureMatch ? clampPct(moistureMatch[1]) : undefined;
  const category = inferCategory(flat, parsedMoisture);
  const moisturePct = parsedMoisture ?? getDefaultMoistureForType(category);

  // 尝试从前几行找品名
  const lines = compact
    .split('\n')
    .map((l) => l.trim())
    .filter(
      (l) =>
        l.length >= 2 &&
        l.length <= 28 &&
        !/(?:成分分析|保证值|粗蛋白|水分|粗脂肪|原料组成|净含量|生产日期|保质期)/.test(l)
    );
  const guessedName = lines[0] || '';

  return {
    name: guessedName,
    category,
    moisturePct,
    proteinPct: proteinMatch ? clampPct(proteinMatch[1]) : undefined,
    fatPct: fatMatch ? clampPct(fatMatch[1]) : undefined,
    ingredients: ingMatch ? ingMatch[1].trim().slice(0, 140) : undefined,
    rawText: compact.trim().slice(0, 400),
  };
}

/** 优先使用视觉大模型解析包装/成分表照片 */
async function tryVisionApi(
  dataUrl: string,
  aiConfig: AiConfig
): Promise<Omit<ParsedFoodLabel, 'source' | 'previewDataUrl'> | null> {
  const endpoint = aiConfig.endpoint.trim().replace(/\/+$/, '');
  if (!endpoint || !aiConfig.apiKey.trim()) return null;

  const url = endpoint.endsWith('/chat/completions')
    ? endpoint
    : `${endpoint}/chat/completions`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${aiConfig.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: aiConfig.model.trim() || 'gpt-4o-mini',
      temperature: 0.1,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `请识别这张猫粮/猫罐头/冻干包装或成分表照片，严格只返回 JSON（不要 markdown 代码块）：
{"name":"产品全名(含口味)","brand":"品牌名","category":"主粮|主食罐|冻干|鲜肉/煮鸡胸|零食猫条 之一","moisturePct":78,"proteinPct":10,"fatPct":5,"ingredients":"主要原料简述(50字内)"}
如果图里未写明水分%，请按食品分类合理估算（干粮约10，主食罐约78，冻干约5，猫条约82）。`,
            },
            {
              type: 'image_url',
              image_url: { url: dataUrl },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) return null;
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content?.trim() || '';
  const cleaned = content.replace(/^```json\s*|\s*```$/g, '').trim();
  const parsed = JSON.parse(cleaned) as Partial<FoodProduct>;

  const validCats: FoodCategory[] = ['主粮', '主食罐', '冻干', '鲜肉/煮鸡胸', '零食猫条'];
  const category = validCats.includes(parsed.category as FoodCategory)
    ? (parsed.category as FoodCategory)
    : inferCategory(parsed.name || '', parsed.moisturePct);

  return {
    name: String(parsed.name || '').trim(),
    brand: parsed.brand ? String(parsed.brand).trim() : undefined,
    category,
    moisturePct: clampPct(parsed.moisturePct) ?? getDefaultMoistureForType(category),
    proteinPct: clampPct(parsed.proteinPct),
    fatPct: clampPct(parsed.fatPct),
    ingredients: parsed.ingredients ? String(parsed.ingredients).trim().slice(0, 140) : undefined,
  };
}

/**
 * 拍照解析罐头/猫粮成分表：
 * 1. 如用户已配置支持视觉的大模型 API，优先 2 秒高精度解析；
 * 2. 未配置（或不支持视觉）时自动按需加载本地 Tesseract 中英文 OCR + 营养成分表正则提取。
 */
export async function analyzeFoodLabelPhoto(
  file: File,
  aiConfig: AiConfig,
  onStatus?: (msg: string) => void
): Promise<ParsedFoodLabel> {
  onStatus?.('正在压缩包装照片...');
  const previewDataUrl = await compressImageFile(file, 1280);

  // Tier 1: AI 视觉大模型（如已配置）
  if (aiConfig.endpoint.trim() && aiConfig.apiKey.trim()) {
    try {
      onStatus?.('正在用 AI 视觉解析品名与成分表...');
      const vision = await tryVisionApi(previewDataUrl, aiConfig);
      if (vision) {
        return { ...vision, source: 'vision', previewDataUrl };
      }
    } catch {
      // 视觉接口不支持图片时自动无缝降级到本地 OCR
    }
  }

  // Tier 2: 免配置本地 OCR（按需懒加载 tesseract.js，不影响首屏速度）
  onStatus?.('正在加载本地中文识别引擎（首次需几秒）...');
  const Tesseract = await import('tesseract.js');
  const result = await Tesseract.recognize(previewDataUrl, 'chi_sim+eng', {
    logger: (m: { status?: string; progress?: number }) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onStatus?.(`正在识别成分表文字 ${Math.round(m.progress * 100)}%...`);
      } else if (m.status === 'loading language traineddata') {
        onStatus?.('首次下载中文识别字库中...');
      }
    },
  });

  const parsed = parseNutritionText(result.data.text || '');
  return {
    ...parsed,
    source: 'ocr',
    previewDataUrl,
  };
}

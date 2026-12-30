export type FieldType = 'number' | 'select' | 'rating' | 'boolean' | 'text';

export interface FieldDefinition {
  key: string;
  label: string;
  type: FieldType;
  unit?: string;
  options?: string[];
  placeholder?: string;
  defaultValue?: string | number | boolean;
  required?: boolean;
}

export interface QuickPreset {
  label: string;
  payload: Record<string, string | number | boolean>;
  note?: string;
}

export type ThemeColor =
  | 'sky'
  | 'cyan'
  | 'blue'
  | 'indigo'
  | 'violet'
  | 'purple'
  | 'fuchsia'
  | 'pink'
  | 'rose'
  | 'red'
  | 'orange'
  | 'amber'
  | 'yellow'
  | 'lime'
  | 'emerald'
  | 'teal'
  | 'slate'
  | 'stone';

export interface RecordTypeDefinition {
  id: string;
  name: string;
  emoji: string;
  color: ThemeColor;
  builtin?: boolean;
  enabled: boolean;
  showInQuickBar: boolean;
  /** 可选周期提醒天数（如驱虫 30 天、剪指甲 14 天），按最近一次记录自动推算下次日期 */
  cycleDays?: number;
  fields: FieldDefinition[];
  quickPresets?: QuickPreset[];
  updatedAt?: string;
}

export type FoodCategory = '主粮' | '主食罐' | '冻干' | '鲜肉/煮鸡胸' | '零食猫条';

export interface FoodProduct {
  id: string;
  name: string;
  brand?: string;
  category: FoodCategory;
  /** 含水量百分比 0-99，例如主食罐 78，干粮 10，冻干 5 */
  moisturePct: number;
  proteinPct?: number;
  fatPct?: number;
  ingredients?: string;
  labelPhotoUrl?: string;
  updatedAt?: string;
}

export interface CatProfile {
  id: string;
  name: string;
  emoji: string;
  gender?: 'boy' | 'girl';
  neutered?: boolean;
  breed?: string;
  birthday?: string; // YYYY-MM-DD
  dailyWaterGoalMl: number;
  /** 是否按最近体重 × 50ml/kg 自动计算每日饮水目标（默认开启） */
  autoWaterGoal?: boolean;
  notes?: string;
  updatedAt?: string;
}

export type MomentMediaKind = 'photo' | 'video' | 'live';

export interface MomentMediaItem {
  id: string;
  kind: MomentMediaKind;
  /** 照片 URL（或视频/实况封面图 DataURL/URL） */
  url: string;
  /** 视频或实况动态短片 URL */
  videoUrl?: string;
}

export interface GrowthMoment {
  id: string;
  catId: string;
  /** YYYY-MM-DD 或 ISO 字符串 */
  date: string;
  caption: string;
  tags?: string[];
  media: MomentMediaItem[];
  createdBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AiConfig {
  endpoint: string;
  apiKey: string;
  model: string;
}

export interface CatRecord {
  id: string;
  catId: string;
  typeId: string;
  timestamp: string; // ISO string
  payload: Record<string, string | number | boolean>;
  note?: string;
  photoDataUrl?: string;
  createdBy?: string;
  updatedAt?: string;
}

export interface SyncConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  syncKey: string;
  autoSync?: boolean;
  lastSyncedAt?: string;
}

export interface AppState {
  version: number;
  /** 标记是否为全新设备的初始示例数据；若为 true，首次云同步时直接采用云端真实数据而不把示例数据合并上去 */
  isSeed?: boolean;
  activeCatId: string;
  cats: CatProfile[];
  recordTypes: RecordTypeDefinition[];
  records: CatRecord[];
  moments?: GrowthMoment[];
  foodCatalog?: FoodProduct[];
  deletedRecordIds?: string[];
  deletedCatIds?: string[];
  deletedTypeIds?: string[];
  deletedMomentIds?: string[];
  deletedFoodIds?: string[];
  enabledPlugins: string[];
  syncConfig?: SyncConfig;
}

export interface ReminderItem {
  type: RecordTypeDefinition;
  lastRecord?: CatRecord;
  nextDueDate: Date;
  daysLeft: number; // negative = overdue
}

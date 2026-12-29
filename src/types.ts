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
  | 'orange'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'rose'
  | 'teal'
  | 'indigo';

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

export interface CatProfile {
  id: string;
  name: string;
  emoji: string;
  breed?: string;
  birthday?: string; // YYYY-MM-DD
  dailyWaterGoalMl: number;
  notes?: string;
  updatedAt?: string;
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
  deletedRecordIds?: string[];
  deletedCatIds?: string[];
  deletedTypeIds?: string[];
  enabledPlugins: string[];
  syncConfig?: SyncConfig;
}

export interface ReminderItem {
  type: RecordTypeDefinition;
  lastRecord?: CatRecord;
  nextDueDate: Date;
  daysLeft: number; // negative = overdue
}

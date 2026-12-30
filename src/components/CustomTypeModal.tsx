import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { FieldDefinition, FieldType, RecordTypeDefinition, ThemeColor } from '../types';
import { COLOR_STYLES } from '../lib/defaults';

const EMOJI_PRESETS = [
  '🪥', '🧼', '🫧', '🧽', '🪣', '🚿', '🛁', '🧹', '🧺', '🧻',
  '✂️', '🪮', '👁️', '👂', '🐾', '🧴', '✨', '🩹', '🔦', '🩺',
  '💊', '💉', '🌡️', '⚖️', '📏', '🏥', '💧', '🥣', '🍖', '🥫',
  '🐟', '🍗', '🧶', '🪶', '🎾', '🪵', '🛏️', '📦', '💩', '⭐',
];
const COLORS: ThemeColor[] = [
  'orange', 'amber', 'yellow', 'lime', 'emerald', 'teal',
  'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple',
  'fuchsia', 'pink', 'rose', 'red', 'slate', 'stone',
];

const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  number: '数值',
  select: '单选标签',
  rating: '星级评分',
  boolean: '开关(是/否)',
  text: '短文本',
};

interface DraftField {
  id: string;
  key: string;
  label: string;
  type: FieldType;
  unit: string;
  optionsText: string;
}

interface CustomTypeModalProps {
  open: boolean;
  editingType?: RecordTypeDefinition | null;
  onClose: () => void;
  onSave: (type: RecordTypeDefinition) => void;
}

export const CustomTypeModal: React.FC<CustomTypeModalProps> = ({
  open,
  editingType,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🪥');
  const [color, setColor] = useState<ThemeColor>('teal');
  const [showInQuickBar, setShowInQuickBar] = useState(true);
  const [cycleDays, setCycleDays] = useState('');
  const [fields, setFields] = useState<DraftField[]>([]);

  useEffect(() => {
    if (!open) return;
    if (editingType) {
      setName(editingType.name);
      setEmoji(editingType.emoji);
      setColor(editingType.color);
      setShowInQuickBar(editingType.showInQuickBar);
      setCycleDays(editingType.cycleDays ? String(editingType.cycleDays) : '');
      setFields(
        editingType.fields.map((f, idx) => ({
          id: `f-${idx}-${f.key}`,
          key: f.key,
          label: f.label,
          type: f.type,
          unit: f.unit ?? '',
          optionsText: (f.options ?? []).join('，'),
        }))
      );
    } else {
      setName('');
      setEmoji('🪥');
      setColor('teal');
      setShowInQuickBar(true);
      setCycleDays('');
      setFields([
        {
          id: 'f-init-1',
          key: 'status',
          label: '完成状态',
          type: 'select',
          unit: '',
          optionsText: '顺利完成，有点抗拒，改天再试',
        },
      ]);
    }
  }, [open, editingType]);

  if (!open) return null;

  const addField = () => {
    const idx = fields.length + 1;
    setFields([
      ...fields,
      {
        id: `f-${Date.now()}-${idx}`,
        key: `field_${idx}`,
        label: '',
        type: 'text',
        unit: '',
        optionsText: '',
      },
    ]);
  };

  const updateField = (id: string, patch: Partial<DraftField>) => {
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const removeField = (id: string) => {
    setFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const builtFields: FieldDefinition[] = fields
      .filter((f) => f.label.trim())
      .map((f, idx) => {
        const key = f.key.trim() || `custom_${idx + 1}`;
        const def: FieldDefinition = {
          key,
          label: f.label.trim(),
          type: f.type,
        };
        if (f.type === 'number' && f.unit.trim()) {
          def.unit = f.unit.trim();
        }
        if (f.type === 'select') {
          const opts = f.optionsText
            .split(/[,，\s]+/)
            .map((s) => s.trim())
            .filter(Boolean);
          def.options = opts.length ? opts : ['正常', '异常'];
          def.defaultValue = def.options[0];
        }
        if (f.type === 'rating') def.defaultValue = 5;
        if (f.type === 'boolean') def.defaultValue = true;
        return def;
      });

    const parsedCycle = Number(cycleDays);
    onSave({
      id: editingType?.id ?? `custom-${Date.now()}`,
      name: name.trim(),
      emoji: emoji.trim() || '⭐',
      color,
      builtin: editingType?.builtin ?? false,
      enabled: editingType?.enabled ?? true,
      showInQuickBar,
      cycleDays: parsedCycle > 0 ? Math.round(parsedCycle) : undefined,
      fields: builtFields,
      quickPresets: editingType?.quickPresets,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[2px]">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <h2 className="text-base font-bold text-stone-900">
            {editingType ? `编辑「${editingType.name}」模块` : '新建自定义记录模块'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* 名称 & 图标 */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-semibold text-stone-600">模块名称 *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="如：刷牙、换滤芯、换猫砂"
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">图标 Emoji</label>
              <input
                type="text"
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2 text-center text-lg outline-none focus:border-orange-400 focus:bg-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {EMOJI_PRESETS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => setEmoji(e)}
                className={`h-8 w-8 rounded-xl text-base ${
                  emoji === e ? 'bg-orange-100 ring-2 ring-orange-400' : 'bg-stone-100'
                }`}
              >
                {e}
              </button>
            ))}
          </div>

          {/* 主题色 */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-stone-600">主题颜色（18 色）</label>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-7 w-7 rounded-full transition ${
                    color === c ? 'ring-2 ring-offset-2 ring-stone-800 scale-110' : ''
                  }`}
                  style={{ backgroundColor: COLOR_STYLES[c].dot }}
                />
              ))}
            </div>
          </div>

          {/* 提醒周期 & 首页显示 */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">
                提醒周期（天，可选）
              </label>
              <input
                type="number"
                min={0}
                value={cycleDays}
                onChange={(e) => setCycleDays(e.target.value)}
                placeholder="如 14 或 30，留空不提醒"
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs outline-none focus:border-orange-400 focus:bg-white"
              />
            </div>
            <div className="flex flex-col justify-end">
              <button
                type="button"
                onClick={() => setShowInQuickBar((v) => !v)}
                className={`flex items-center justify-between rounded-2xl border px-3 py-2 text-xs font-semibold ${
                  showInQuickBar
                    ? 'border-orange-200 bg-orange-50 text-orange-700'
                    : 'border-stone-200 bg-stone-50 text-stone-500'
                }`}
              >
                <span>首页快捷入口</span>
                <span>{showInQuickBar ? '开启' : '关闭'}</span>
              </button>
            </div>
          </div>

          {/* 动态自定义字段 */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-stone-600">自定义记录字段</label>
              <button
                type="button"
                onClick={addField}
                className="flex items-center gap-0.5 rounded-xl bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-white active:scale-95"
              >
                <Plus className="h-3 w-3" />
                <span>加字段</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {fields.map((field) => (
                <div
                  key={field.id}
                  className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={field.label}
                      onChange={(e) => updateField(field.id, { label: e.target.value })}
                      placeholder="字段名（如：滤芯型号 / 时长）"
                      className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-orange-400"
                    />
                    <select
                      value={field.type}
                      onChange={(e) =>
                        updateField(field.id, { type: e.target.value as FieldType })
                      }
                      className="rounded-xl border border-stone-200 bg-white px-2 py-1.5 text-xs text-stone-700 outline-none"
                    >
                      {(Object.keys(FIELD_TYPE_LABELS) as FieldType[]).map((ft) => (
                        <option key={ft} value={ft}>
                          {FIELD_TYPE_LABELS[ft]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => removeField(field.id)}
                      className="p-1 text-stone-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {field.type === 'number' && (
                    <input
                      type="text"
                      value={field.unit}
                      onChange={(e) => updateField(field.id, { unit: e.target.value })}
                      placeholder="单位（可选，如 ml、分钟、元）"
                      className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-orange-400"
                    />
                  )}

                  {field.type === 'select' && (
                    <input
                      type="text"
                      value={field.optionsText}
                      onChange={(e) => updateField(field.id, { optionsText: e.target.value })}
                      placeholder="选项（用逗号分隔，如：正常，偏少，需复查）"
                      className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-orange-400"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full rounded-2xl bg-orange-500 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.98]"
          >
            保存模块配置
          </button>
        </form>
      </div>
    </div>
  );
};


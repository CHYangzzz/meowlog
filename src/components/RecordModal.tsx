import React, { useEffect, useRef, useState } from 'react';
import { Camera, Droplets, Mic, MicOff, Plus, Star, Trash2, X } from 'lucide-react';
import { CatRecord, FoodProduct, RecordTypeDefinition } from '../types';
import { COLOR_STYLES } from '../lib/defaults';
import { compressImageFile } from '../lib/helpers';
import { getDefaultMoistureForType } from '../lib/hydration';
import { useVoiceInput } from '../lib/voice';

interface RecordModalProps {
  open: boolean;
  type: RecordTypeDefinition | null;
  editingRecord?: CatRecord | null;
  foodCatalog?: FoodProduct[];
  onOpenAddFood?: () => void;
  onClose: () => void;
  onSave: (data: {
    typeId: string;
    timestamp: string;
    payload: Record<string, string | number | boolean>;
    note?: string;
    photoDataUrl?: string;
    existingId?: string;
  }) => void;
}

function toLocalDatetimeInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const RecordModal: React.FC<RecordModalProps> = ({
  open,
  type,
  editingRecord,
  foodCatalog = [],
  onOpenAddFood,
  onClose,
  onSave,
}) => {
  const [payload, setPayload] = useState<Record<string, string | number | boolean>>({});
  const [moistureInput, setMoistureInput] = useState<string>('10');
  const [selectedFoodId, setSelectedFoodId] = useState<string>('');
  const [note, setNote] = useState('');
  const [timeInput, setTimeInput] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const noteBaseRef = useRef('');
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const noteVoice = useVoiceInput({
    onTranscript: (spoken) => {
      const prefix = noteBaseRef.current ? `${noteBaseRef.current} ` : '';
      setNote(`${prefix}${spoken}`);
    },
  });

  useEffect(() => {
    if (!open || !type) return;
    if (editingRecord) {
      setPayload({ ...editingRecord.payload });
      setSelectedFoodId(String(editingRecord.payload.foodId || ''));
      const existingMoisture = editingRecord.payload.moisturePct;
      setMoistureInput(
        existingMoisture !== undefined && existingMoisture !== ''
          ? String(existingMoisture)
          : String(getDefaultMoistureForType(String(editingRecord.payload.foodType || '主粮')))
      );
      setNote(editingRecord.note ?? '');
      setTimeInput(toLocalDatetimeInput(editingRecord.timestamp));
      setPhotoDataUrl(editingRecord.photoDataUrl);
    } else {
      const defaults: Record<string, string | number | boolean> = {};
      for (const f of type.fields) {
        if (f.defaultValue !== undefined) defaults[f.key] = f.defaultValue;
        else if (f.type === 'select' && f.options?.length) defaults[f.key] = f.options[0];
        else if (f.type === 'rating') defaults[f.key] = 5;
        else if (f.type === 'boolean') defaults[f.key] = false;
        else defaults[f.key] = '';
      }
      setPayload(defaults);
      setSelectedFoodId('');
      setMoistureInput(String(getDefaultMoistureForType(String(defaults.foodType || '主粮'))));
      setNote('');
      setTimeInput(toLocalDatetimeInput(new Date().toISOString()));
      setPhotoDataUrl(undefined);
    }
  }, [open, type, editingRecord]);

  if (!open || !type) return null;

  const theme = COLOR_STYLES[type.color] ?? COLOR_STYLES.orange;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await compressImageFile(file);
      setPhotoDataUrl(dataUrl);
    } catch {
      alert('图片处理失败，请重试');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: Record<string, string | number | boolean> = {};
    for (const f of type.fields) {
      const raw = payload[f.key];
      if (f.type === 'number') {
        if (raw !== '' && raw !== undefined && !Number.isNaN(Number(raw))) {
          cleaned[f.key] = Number(raw);
        }
      } else if (f.type === 'rating') {
        cleaned[f.key] = Number(raw || 5);
      } else if (f.type === 'boolean') {
        cleaned[f.key] = Boolean(raw);
      } else if (raw !== undefined && String(raw).trim() !== '') {
        cleaned[f.key] = String(raw).trim();
      }
    }
    if (type.id === 'food') {
      const mPct = Math.max(0, Math.min(99, Number(moistureInput) || 0));
      const grams = Number(cleaned.amount) || 0;
      cleaned.moisturePct = mPct;
      cleaned.waterMl = Math.round((grams * mPct) / 100);
      if (selectedFoodId) cleaned.foodId = selectedFoodId;
    }
    const iso = timeInput ? new Date(timeInput).toISOString() : new Date().toISOString();
    onSave({
      typeId: type.id,
      timestamp: iso,
      payload: cleaned,
      note: note.trim() || undefined,
      photoDataUrl,
      existingId: editingRecord?.id,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[2px]">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2.5">
            <span className={`flex h-10 w-10 items-center justify-center rounded-2xl text-xl ${theme.soft}`}>
              {type.emoji}
            </span>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                {editingRecord ? `编辑${type.name}` : `记录${type.name}`}
              </h2>
              {type.cycleDays ? (
                <p className="text-[11px] text-stone-400">每 {type.cycleDays} 天自动推算下次提醒</p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-500 active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* 饮食专属：一键选择食品库中的罐头/猫粮/冻干，自动带出含水量 */}
          {type.id === 'food' && (
            <div className="rounded-2xl bg-orange-50/70 border border-orange-100 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-700">🥫 从食品库一键选择</span>
                {onOpenAddFood && (
                  <button
                    type="button"
                    onClick={onOpenAddFood}
                    className="inline-flex items-center gap-0.5 rounded-full bg-orange-500 px-2.5 py-1 text-[11px] font-semibold text-white active:scale-95"
                  >
                    <Plus className="h-3 w-3" />
                    <span>拍照录入新食品</span>
                  </button>
                )}
              </div>
              {foodCatalog.length === 0 ? (
                <p className="text-[11px] text-stone-500">
                  点击右上角「拍照录入新食品」，拍下罐头/猫粮成分表后下次喂食就能一键带出含水量！
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {foodCatalog.map((food) => {
                    const active = selectedFoodId === food.id;
                    return (
                      <button
                        key={food.id}
                        type="button"
                        onClick={() => {
                          setSelectedFoodId(food.id);
                          setPayload((prev) => ({
                            ...prev,
                            foodType: food.category,
                            brand: food.name,
                          }));
                          setMoistureInput(String(food.moisturePct));
                        }}
                        className={`rounded-xl px-2.5 py-1 text-xs font-medium transition active:scale-95 ${
                          active
                            ? 'bg-orange-500 text-white shadow-xs'
                            : 'bg-white text-stone-700 border border-orange-200/80'
                        }`}
                      >
                        {food.name} · {food.moisturePct}%水
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {type.fields.map((field) => (
            <div key={field.key}>
              <label className="mb-1.5 block text-xs font-semibold text-stone-600">
                {field.label}
                {field.unit ? <span className="ml-1 font-normal text-stone-400">({field.unit})</span> : null}
              </label>

              {field.type === 'number' && (
                <div className="relative">
                  <input
                    type="number"
                    step="any"
                    required={field.required}
                    value={payload[field.key] === undefined ? '' : String(payload[field.key])}
                    onChange={(e) => setPayload({ ...payload, [field.key]: e.target.value })}
                    placeholder={field.placeholder ?? '输入数值'}
                    className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 outline-none focus:border-orange-400 focus:bg-white"
                  />
                  {field.unit && (
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-stone-400">
                      {field.unit}
                    </span>
                  )}
                </div>
              )}

              {field.type === 'text' && (
                <input
                  type="text"
                  required={field.required}
                  value={String(payload[field.key] ?? '')}
                  onChange={(e) => setPayload({ ...payload, [field.key]: e.target.value })}
                  placeholder={field.placeholder ?? `填写${field.label}`}
                  className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-orange-400 focus:bg-white"
                />
              )}

              {field.type === 'select' && (
                <div className="flex flex-wrap gap-2">
                  {(field.options ?? []).map((opt) => {
                    const active = payload[field.key] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setPayload({ ...payload, [field.key]: opt });
                          if (type.id === 'food' && field.key === 'foodType' && !selectedFoodId) {
                            setMoistureInput(String(getDefaultMoistureForType(opt)));
                          }
                        }}
                        className={`rounded-2xl px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                          active
                            ? `${theme.bg} text-white shadow-xs`
                            : 'bg-stone-100 text-stone-600 hover:bg-stone-200/70'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              {field.type === 'rating' && (
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const active = Number(payload[field.key] || 0) >= n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setPayload({ ...payload, [field.key]: n })}
                        className="p-1 active:scale-90 transition"
                      >
                        <Star
                          className={`h-7 w-7 ${
                            active ? 'fill-amber-400 text-amber-400' : 'text-stone-300'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              {field.type === 'boolean' && (
                <button
                  type="button"
                  onClick={() => setPayload({ ...payload, [field.key]: !payload[field.key] })}
                  className={`flex items-center justify-between w-full rounded-2xl border px-3.5 py-2.5 text-sm font-medium transition ${
                    payload[field.key]
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-stone-200 bg-stone-50 text-stone-600'
                  }`}
                >
                  <span>{payload[field.key] ? '是 / 已完成' : '否'}</span>
                  <span
                    className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition ${
                      payload[field.key] ? 'bg-emerald-500 justify-end' : 'bg-stone-300 justify-start'
                    }`}
                  >
                    <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
                  </span>
                </button>
              )}
            </div>
          ))}

          {/* 饮食专属：自动含水量折算预览 */}
          {type.id === 'food' && (
            <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-800">
                  <Droplets className="h-3.5 w-3.5 text-sky-500" />
                  <span>食物含水量自动计入饮水</span>
                </div>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-sky-600 border border-sky-100">
                  +{Math.round(((Number(payload.amount) || 0) * (Number(moistureInput) || 0)) / 100)} ml
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-stone-500 shrink-0">含水量(%)</span>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={99}
                  value={moistureInput}
                  onChange={(e) => setMoistureInput(e.target.value)}
                  className="w-20 rounded-xl border border-sky-200 bg-white px-2.5 py-1 text-xs font-bold text-sky-900 outline-none focus:border-sky-400"
                />
                <span className="text-[11px] text-stone-400 truncate">
                  {Number(payload.amount) || 0}g × {Number(moistureInput) || 0}%
                </span>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-stone-600">记录时间</label>
            <input
              type="datetime-local"
              value={timeInput}
              onChange={(e) => setTimeInput(e.target.value)}
              className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm text-stone-800 outline-none focus:border-orange-400 focus:bg-white"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-stone-600">备注</label>
              <button
                type="button"
                onClick={() => {
                  if (!noteVoice.listening) {
                    noteBaseRef.current = note.trim();
                    if (!noteVoice.supported) noteTextareaRef.current?.focus();
                  }
                  noteVoice.toggle();
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition active:scale-95 ${
                  noteVoice.listening
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'bg-stone-100 text-stone-600 hover:bg-orange-50 hover:text-orange-600'
                }`}
              >
                {noteVoice.listening ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                <span>{noteVoice.listening ? '停止录音' : '语音备注'}</span>
              </button>
            </div>
            <textarea
              ref={noteTextareaRef}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="补充细节，或点右上角语音备注（可选）..."
              className="w-full resize-none rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm text-stone-900 outline-none focus:border-orange-400 focus:bg-white"
            />
            {noteVoice.hint && (
              <p className="mt-1 text-[11px] text-stone-500">{noteVoice.hint}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-stone-600">拍照 / 附件（可选）</label>
            {photoDataUrl ? (
              <div className="relative inline-block">
                <img
                  src={photoDataUrl}
                  alt="附件预览"
                  className="h-24 w-24 rounded-2xl object-cover border border-stone-200"
                />
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl(undefined)}
                  className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-stone-900/80 text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-stone-300 bg-stone-50 py-3 text-xs font-medium text-stone-500 active:bg-stone-100">
                <Camera className="h-4 w-4" />
                <span>{uploading ? '处理照片中...' : '拍照或从相册选择（自动压缩）'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <button
            type="submit"
            className="w-full rounded-2xl bg-orange-500 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.98] transition"
          >
            {editingRecord ? '保存修改' : '保存记录'}
          </button>
        </form>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { CatProfile } from '../types';
import { WATER_ML_PER_KG } from '../lib/hydration';
import { GenderIcon } from './GenderIcon';

const CAT_EMOJIS = ['🐱', '🐈', '🐈‍⬛', '🦁', '🐯', '🐾', '🧡', '🤍'];

interface CatProfileModalProps {
  open: boolean;
  editingCat?: CatProfile | null;
  latestWeightKg?: number | null;
  canDelete: boolean;
  onClose: () => void;
  onSave: (cat: CatProfile) => void;
  onDelete?: (catId: string) => void;
}

export const CatProfileModal: React.FC<CatProfileModalProps> = ({
  open,
  editingCat,
  latestWeightKg = null,
  canDelete,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🐱');
  const [gender, setGender] = useState<'boy' | 'girl' | undefined>(undefined);
  const [neutered, setNeutered] = useState(false);
  const [breed, setBreed] = useState('');
  const [birthday, setBirthday] = useState('');
  const [autoWaterGoal, setAutoWaterGoal] = useState(true);
  const [waterGoal, setWaterGoal] = useState('180');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingCat) {
      setName(editingCat.name);
      setEmoji(editingCat.emoji);
      setGender(editingCat.gender);
      setNeutered(Boolean(editingCat.neutered));
      setBreed(editingCat.breed ?? '');
      setBirthday(editingCat.birthday ?? '');
      setAutoWaterGoal(editingCat.autoWaterGoal !== false);
      setWaterGoal(String(editingCat.dailyWaterGoalMl || 180));
      setNotes(editingCat.notes ?? '');
    } else {
      setName('');
      setEmoji('🐱');
      setGender(undefined);
      setNeutered(false);
      setBreed('');
      setBirthday('');
      setAutoWaterGoal(true);
      setWaterGoal('180');
      setNotes('');
    }
  }, [open, editingCat]);

  if (!open) return null;

  const autoComputedMl =
    latestWeightKg && latestWeightKg > 0
      ? Math.max(30, Math.round(latestWeightKg * WATER_ML_PER_KG))
      : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      id: editingCat?.id ?? `cat-${Date.now()}`,
      name: name.trim(),
      emoji,
      gender,
      neutered,
      breed: breed.trim() || undefined,
      birthday: birthday || undefined,
      autoWaterGoal,
      dailyWaterGoalMl: Math.max(30, Number(waterGoal) || autoComputedMl || 180),
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <h2 className="text-base font-bold text-stone-900">
            {editingCat ? `编辑 ${editingCat.name} 的档案` : '添加一只小猫'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-stone-600">头像</label>
            <div className="flex flex-wrap gap-2">
              {CAT_EMOJIS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setEmoji(item)}
                  className={`flex h-10 w-10 items-center justify-center rounded-2xl text-xl transition ${
                    emoji === item ? 'bg-orange-100 ring-2 ring-orange-400' : 'bg-stone-100'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-stone-600">性别</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setGender('boy')}
                className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-2xl border px-2 py-2 text-xs font-semibold transition active:scale-95 ${
                  gender === 'boy'
                    ? 'border-sky-300 bg-sky-50 text-sky-700 ring-1 ring-sky-300'
                    : 'border-stone-200 bg-stone-50 text-stone-600'
                }`}
              >
                <GenderIcon gender="boy" className="h-3.5 w-3.5 shrink-0" />
                <span>弟弟(公)</span>
              </button>
              <button
                type="button"
                onClick={() => setGender('girl')}
                className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-2xl border px-2 py-2 text-xs font-semibold transition active:scale-95 ${
                  gender === 'girl'
                    ? 'border-pink-300 bg-pink-50 text-pink-600 ring-1 ring-pink-300'
                    : 'border-stone-200 bg-stone-50 text-stone-600'
                }`}
              >
                <GenderIcon gender="girl" className="h-3.5 w-3.5 shrink-0" />
                <span>妹妹(母)</span>
              </button>
              <button
                type="button"
                onClick={() => setNeutered((v) => !v)}
                className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-2xl border px-2 py-2 text-xs font-semibold transition active:scale-95 ${
                  neutered
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'border-stone-200 bg-stone-50 text-stone-500'
                }`}
              >
                <span>{neutered ? '✓ 已绝育' : '未绝育'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">名字 *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="如：年糕、布丁"
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">品种</label>
              <input
                type="text"
                value={breed}
                onChange={(e) => setBreed(e.target.value)}
                placeholder="如：英短、狸花"
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:bg-white"
              />
            </div>
          </div>

          {/* 生日单独整行，避免 iOS 原生日期选择器挤压相邻输入框 */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">生日</label>
            <input
              type="date"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              className="w-full min-w-0 appearance-none rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm text-stone-800 outline-none focus:border-orange-400 focus:bg-white"
            />
          </div>

          {/* 每日饮水目标：按体重自动计算（50ml/kg）或手动设定 */}
          <div className="rounded-2xl border border-sky-100 bg-sky-50/50 p-3 space-y-2">
            <button
              type="button"
              onClick={() => setAutoWaterGoal((v) => !v)}
              className="flex w-full items-center justify-between text-left"
            >
              <div>
                <div className="text-xs font-bold text-stone-800">
                  💧 按体重自动算饮水目标（{WATER_ML_PER_KG}ml/kg）
                </div>
                <div className="text-[11px] text-stone-500">
                  {autoComputedMl
                    ? `最近体重 ${latestWeightKg}kg × ${WATER_ML_PER_KG}ml = ${autoComputedMl}ml/天`
                    : '记录体重后将自动按 50ml/kg 实时更新'}
                </div>
              </div>
              <span
                className={`ml-2 inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${
                  autoWaterGoal ? 'bg-sky-500 justify-end' : 'bg-stone-300 justify-start'
                }`}
              >
                <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
              </span>
            </button>

            {(!autoWaterGoal || !autoComputedMl) && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-stone-500">
                  {autoWaterGoal ? '暂无体重时的备用目标 (ml/天)' : '手动设定目标 (ml/天)'}
                </label>
                <input
                  type="number"
                  min={30}
                  value={waterGoal}
                  onChange={(e) => setWaterGoal(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-400"
                />
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">性格 / 注意事项</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="如：玻璃胃、对鸡肉过敏、爱喝流动水"
              className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:bg-white"
            />
          </div>

          <div className="flex gap-2 pt-2">
            {editingCat && canDelete && onDelete && (
              <button
                type="button"
                onClick={() => {
                  if (confirm(`确定删除「${editingCat.name}」及其记录吗？`)) {
                    onDelete(editingCat.id);
                    onClose();
                  }
                }}
                className="flex items-center justify-center gap-1 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
                删除
              </button>
            )}
            <button
              type="submit"
              className="flex-1 rounded-2xl bg-orange-500 py-2.5 text-sm font-bold text-white shadow-sm active:scale-[0.98]"
            >
              保存档案
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

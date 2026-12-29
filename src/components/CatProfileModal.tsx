import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { CatProfile } from '../types';
import { GenderIcon } from './GenderIcon';

const CAT_EMOJIS = ['🐱', '🐈', '🐈‍⬛', '🦁', '🐯', '🐾', '🧡', '🤍'];

interface CatProfileModalProps {
  open: boolean;
  editingCat?: CatProfile | null;
  canDelete: boolean;
  onClose: () => void;
  onSave: (cat: CatProfile) => void;
  onDelete?: (catId: string) => void;
}

export const CatProfileModal: React.FC<CatProfileModalProps> = ({
  open,
  editingCat,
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
      setWaterGoal(String(editingCat.dailyWaterGoalMl || 180));
      setNotes(editingCat.notes ?? '');
    } else {
      setName('');
      setEmoji('🐱');
      setGender(undefined);
      setNeutered(false);
      setBreed('');
      setBirthday('');
      setWaterGoal('180');
      setNotes('');
    }
  }, [open, editingCat]);

  if (!open) return null;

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
      dailyWaterGoalMl: Math.max(50, Number(waterGoal) || 180),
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">生日</label>
              <input
                type="date"
                value={birthday}
                onChange={(e) => setBirthday(e.target.value)}
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">每日饮水目标 (ml)</label>
              <input
                type="number"
                value={waterGoal}
                onChange={(e) => setWaterGoal(e.target.value)}
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:bg-white"
              />
            </div>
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

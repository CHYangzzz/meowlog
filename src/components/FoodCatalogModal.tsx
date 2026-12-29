import React, { useEffect, useState } from 'react';
import { Camera, Trash2, X } from 'lucide-react';
import { FoodCategory, FoodProduct, SyncConfig } from '../types';
import { DEFAULT_MOISTURE_PCT } from '../lib/hydration';
import { uploadGrowthPhoto } from '../lib/mediaStorage';

const CATEGORIES: FoodCategory[] = ['主食罐', '主粮', '冻干', '鲜肉/煮鸡胸', '零食猫条'];

const MOISTURE_PRESETS: Record<FoodCategory, number[]> = {
  主食罐: [75, 78, 80, 82],
  主粮: [8, 10, 12],
  冻干: [3, 5, 8],
  '鲜肉/煮鸡胸': [68, 72, 75],
  零食猫条: [80, 82, 85, 88],
};

interface FoodCatalogModalProps {
  open: boolean;
  editingFood?: FoodProduct | null;
  syncConfig?: SyncConfig;
  onClose: () => void;
  onSave: (food: FoodProduct) => void;
  onDelete?: (foodId: string) => void;
}

export const FoodCatalogModal: React.FC<FoodCatalogModalProps> = ({
  open,
  editingFood,
  syncConfig,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<FoodCategory>('主食罐');
  const [moisturePct, setMoisturePct] = useState('78');
  const [proteinPct, setProteinPct] = useState('');
  const [fatPct, setFatPct] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [labelPhotoUrl, setLabelPhotoUrl] = useState<string | undefined>(undefined);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUploadingPhoto(false);
    if (editingFood) {
      setName(editingFood.name);
      setBrand(editingFood.brand ?? '');
      setCategory(editingFood.category);
      setMoisturePct(String(editingFood.moisturePct));
      setProteinPct(editingFood.proteinPct !== undefined ? String(editingFood.proteinPct) : '');
      setFatPct(editingFood.fatPct !== undefined ? String(editingFood.fatPct) : '');
      setIngredients(editingFood.ingredients ?? '');
      setLabelPhotoUrl(editingFood.labelPhotoUrl);
    } else {
      setName('');
      setBrand('');
      setCategory('主食罐');
      setMoisturePct('78');
      setProteinPct('');
      setFatPct('');
      setIngredients('');
      setLabelPhotoUrl(undefined);
    }
  }, [open, editingFood]);

  if (!open) return null;

  const handleCategoryPick = (cat: FoodCategory) => {
    setCategory(cat);
    if (!editingFood) {
      setMoisturePct(String(DEFAULT_MOISTURE_PCT[cat]));
    }
  };

  const handleOptionalPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const uploaded = await uploadGrowthPhoto(file, syncConfig);
      setLabelPhotoUrl(uploaded.url);
    } catch {
      alert('图片上传失败，请重试');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const mPct = Math.max(0, Math.min(99, Number(moisturePct) || 0));
    onSave({
      id: editingFood?.id ?? `food-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      brand: brand.trim() || undefined,
      category,
      moisturePct: mPct,
      proteinPct: proteinPct !== '' ? Number(proteinPct) : undefined,
      fatPct: fatPct !== '' ? Number(fatPct) : undefined,
      ingredients: ingredients.trim() || undefined,
      labelPhotoUrl,
      updatedAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px]">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-stone-100">
          <h2 className="text-base font-bold text-stone-900">
            {editingFood ? `编辑食品 · ${editingFood.name}` : '🥫 录入罐头 / 猫粮 / 冻干'}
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
          {/* 分类 */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-stone-600">食品分类</label>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleCategoryPick(c)}
                  className={`rounded-2xl px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                    category === c
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100 text-stone-600'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* 品名 & 营养参数 */}
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">
                品名 / 口味 *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="如：巅峰牛肉主食罐、渴望鸡肉粮、K9羊心冻干"
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm outline-none focus:border-orange-400 focus:bg-white"
              />
            </div>

            <div className="rounded-2xl border border-sky-100 bg-sky-50/50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-sky-800">💧 含水量 (%) *</label>
                <div className="flex items-center gap-1">
                  {MOISTURE_PRESETS[category].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setMoisturePct(String(val))}
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold transition ${
                        Number(moisturePct) === val
                          ? 'bg-sky-500 text-white'
                          : 'bg-white text-sky-700 border border-sky-200'
                      }`}
                    >
                      {val}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                step="0.1"
                min={0}
                max={99}
                required
                value={moisturePct}
                onChange={(e) => setMoisturePct(e.target.value)}
                className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-sm font-bold text-sky-900 outline-none focus:border-sky-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-600">
                  粗蛋白 %（可选）
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={99}
                  value={proteinPct}
                  onChange={(e) => setProteinPct(e.target.value)}
                  placeholder="看包装保证值"
                  className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-600">
                  粗脂肪 %（可选）
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={99}
                  value={fatPct}
                  onChange={(e) => setFatPct(e.target.value)}
                  placeholder="看包装保证值"
                  className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">
                品牌（可选）
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="如：Ziwi、K9、渴望、百利"
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm outline-none focus:border-orange-400 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">
                主要成分 / 备注（可选）
              </label>
              <textarea
                rows={2}
                value={ingredients}
                onChange={(e) => setIngredients(e.target.value)}
                placeholder="如：无谷鸡肉配方、含牛磺酸..."
                className="w-full resize-none rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs outline-none focus:border-orange-400 focus:bg-white"
              />
            </div>

            {/* 可选留一张包装图当备忘，不跑 OCR */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">
                包装参考图（可选，仅存档查看）
              </label>
              {labelPhotoUrl ? (
                <div className="relative inline-block">
                  <img
                    src={labelPhotoUrl}
                    alt="包装参考图"
                    className="h-20 w-20 rounded-xl object-cover border border-stone-200"
                  />
                  <button
                    type="button"
                    onClick={() => setLabelPhotoUrl(undefined)}
                    className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-stone-900/80 text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-dashed border-stone-300 bg-stone-50 py-2.5 text-xs font-medium text-stone-500">
                  <Camera className="h-4 w-4" />
                  <span>{uploadingPhoto ? '上传中...' : '选一张包装/配料表图留档（可选）'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingPhoto}
                    onChange={handleOptionalPhoto}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            {editingFood && onDelete && (
              <button
                type="button"
                onClick={() => {
                  if (confirm(`从食品库删除「${editingFood.name}」？`)) {
                    onDelete(editingFood.id);
                    onClose();
                  }
                }}
                className="flex items-center gap-1 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
                <span>删除</span>
              </button>
            )}
            <button
              type="submit"
              disabled={uploadingPhoto}
              className="flex-1 rounded-2xl bg-stone-900 py-3 text-sm font-bold text-white disabled:opacity-50 active:scale-[0.98]"
            >
              保存到食品库
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

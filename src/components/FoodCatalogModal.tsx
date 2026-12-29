import React, { useEffect, useState } from 'react';
import { Camera, Loader2, Sparkles, Trash2, X } from 'lucide-react';
import { FoodCategory, FoodProduct, SyncConfig } from '../types';
import { loadAiConfig } from '../lib/aiAnalysis';
import { analyzeFoodLabelPhoto } from '../lib/foodLabelParser';
import { DEFAULT_MOISTURE_PCT } from '../lib/hydration';
import { uploadGrowthPhoto } from '../lib/mediaStorage';

const CATEGORIES: FoodCategory[] = ['主食罐', '主粮', '冻干', '鲜肉/煮鸡胸', '零食猫条'];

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

  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setScanStatus(null);
    setScanning(false);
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
    if (!editingFood && !scanStatus) {
      setMoisturePct(String(DEFAULT_MOISTURE_PCT[cat]));
    }
  };

  const handleLabelPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanning(true);
    setScanStatus('准备解析包装成分表...');
    try {
      const aiCfg = loadAiConfig();
      const [parsed, uploaded] = await Promise.all([
        analyzeFoodLabelPhoto(file, aiCfg, (msg) => setScanStatus(msg)),
        uploadGrowthPhoto(file, syncConfig).catch(() => null),
      ]);

      if (parsed.name && !name.trim()) setName(parsed.name);
      if (parsed.brand && !brand.trim()) setBrand(parsed.brand);
      setCategory(parsed.category);
      setMoisturePct(String(parsed.moisturePct));
      if (parsed.proteinPct !== undefined) setProteinPct(String(parsed.proteinPct));
      if (parsed.fatPct !== undefined) setFatPct(String(parsed.fatPct));
      if (parsed.ingredients) setIngredients(parsed.ingredients);
      setLabelPhotoUrl(uploaded?.url || parsed.previewDataUrl);

      setScanStatus(
        parsed.source === 'vision'
          ? '✨ AI 视觉已解析包装与成分表，请核对含水量(%)后保存'
          : '✅ 本地 OCR 已识别成分表，请核对品名和含水量(%)（曲面反光可手动微调）'
      );
    } catch (err) {
      setScanStatus(
        err instanceof Error
          ? `识别遇到问题：${err.message}，可直接手动填写下方参数`
          : '识别失败，请手动填写下方参数'
      );
    } finally {
      setScanning(false);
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
          {/* 拍照自动识别包装/成分表 */}
          <div className="rounded-2xl bg-gradient-to-br from-orange-50 to-amber-50/70 border border-orange-100 p-3 space-y-2">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-orange-500 py-2.5 text-xs font-bold text-white shadow-xs active:scale-[0.98]">
              {scanning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Camera className="h-4 w-4" />
              )}
              <span>{scanning ? '正在解析包装成分表...' : '拍照 / 选图自动解析品名与含水量'}</span>
              <input
                type="file"
                accept="image/*"
                disabled={scanning}
                onChange={handleLabelPhoto}
                className="hidden"
              />
            </label>
            <p className="flex items-center gap-1 text-[11px] text-stone-500">
              <Sparkles className="h-3 w-3 text-orange-500 shrink-0" />
              <span>对准罐身/包装背面的「成分分析保证值（水分%、粗蛋白%）」拍照识别最准</span>
            </p>
            {scanStatus && (
              <div className="rounded-xl bg-white/90 px-3 py-2 text-[11px] text-stone-700 border border-orange-100">
                {scanStatus}
              </div>
            )}
            {labelPhotoUrl && (
              <img
                src={labelPhotoUrl}
                alt="成分表照片"
                className="h-20 w-20 rounded-xl object-cover border border-orange-200"
              />
            )}
          </div>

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

          {/* 品名 & 品牌 */}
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

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-sky-700">
                  含水量 (%) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={99}
                  required
                  value={moisturePct}
                  onChange={(e) => setMoisturePct(e.target.value)}
                  className="w-full rounded-2xl border border-sky-200 bg-sky-50/50 px-3 py-2 text-sm font-bold text-sky-900 outline-none focus:border-sky-400 focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-600">
                  粗蛋白 (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={99}
                  value={proteinPct}
                  onChange={(e) => setProteinPct(e.target.value)}
                  placeholder="可选"
                  className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-600">
                  粗脂肪 (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={99}
                  value={fatPct}
                  onChange={(e) => setFatPct(e.target.value)}
                  placeholder="可选"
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
                主要成分 / 原料（可选）
              </label>
              <textarea
                rows={2}
                value={ingredients}
                onChange={(e) => setIngredients(e.target.value)}
                placeholder="拍照解析后自动填入，也可手动补充..."
                className="w-full resize-none rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs outline-none focus:border-orange-400 focus:bg-white"
              />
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
              disabled={scanning}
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

import React, { useMemo, useState } from 'react';
import { Pencil, Search, Trash2, X } from 'lucide-react';
import { CatRecord, FoodProduct, RecordTypeDefinition } from '../types';
import { COLOR_STYLES } from '../lib/defaults';
import { formatDateHeading, formatRecordSummary, formatTime } from '../lib/helpers';

interface TimelineViewProps {
  records: CatRecord[];
  recordTypes: RecordTypeDefinition[];
  foodCatalog: FoodProduct[];
  onEditRecord: (record: CatRecord, type: RecordTypeDefinition) => void;
  onDeleteRecord: (recordId: string) => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  records,
  recordTypes,
  foodCatalog,
  onEditRecord,
  onDeleteRecord,
}) => {
  const [selectedTypeId, setSelectedTypeId] = useState<string>('all');
  const [keyword, setKeyword] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  const typeMap = useMemo(() => new Map(recordTypes.map((t) => [t.id, t])), [recordTypes]);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return records
      .filter((r) => (selectedTypeId === 'all' ? true : r.typeId === selectedTypeId))
      .filter((r) => {
        if (!q) return true;
        const t = typeMap.get(r.typeId);
        const hay = [
          t?.name ?? '',
          r.note ?? '',
          ...Object.values(r.payload).map((v) => String(v)),
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [records, selectedTypeId, keyword, typeMap]);

  const grouped = useMemo(() => {
    const groups: Array<{ dateKey: string; heading: string; items: CatRecord[] }> = [];
    for (const r of filtered) {
      const d = new Date(r.timestamp);
      const dateKey = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      let group = groups.find((g) => g.dateKey === dateKey);
      if (!group) {
        group = { dateKey, heading: formatDateHeading(r.timestamp), items: [] };
        groups.push(group);
      }
      group.items.push(r);
    }
    return groups;
  }, [filtered]);

  return (
    <div className="space-y-3.5 pb-6">
      {/* 搜索框 */}
      <div className="flex items-center gap-2 rounded-2xl bg-white border border-stone-200/80 px-3.5 py-2.5 shadow-xs">
        <Search className="h-4 w-4 text-stone-400" />
        <input
          type="text"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索品牌、药品、备注..."
          className="flex-1 bg-transparent text-sm text-stone-800 placeholder:text-stone-400 outline-none"
        />
        {keyword && (
          <button type="button" onClick={() => setKeyword('')} className="text-stone-400">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* 类型筛选胶囊 */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setSelectedTypeId('all')}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
            selectedTypeId === 'all'
              ? 'bg-stone-900 text-white'
              : 'bg-white border border-stone-200 text-stone-600'
          }`}
        >
          全部 ({records.length})
        </button>
        {recordTypes
          .filter((t) => t.enabled)
          .map((t) => {
            const active = selectedTypeId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTypeId(t.id)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-orange-500 text-white'
                    : 'bg-white border border-stone-200 text-stone-600'
                }`}
              >
                {t.emoji} {t.name}
              </button>
            );
          })}
      </div>

      {/* 分日记录列表 */}
      {grouped.length === 0 ? (
        <div className="rounded-3xl bg-white border border-stone-100 py-12 text-center text-xs text-stone-400">
          没有找到符合条件的记录 🐾
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => (
            <div key={group.dateKey}>
              <div className="mb-2 px-1 text-xs font-bold text-stone-500">{group.heading}</div>
              <div className="space-y-2">
                {group.items.map((rec) => {
                  const type = typeMap.get(rec.typeId);
                  const theme = COLOR_STYLES[type?.color ?? 'orange'];
                  const tags = formatRecordSummary(rec, type, foodCatalog);
                  return (
                    <div
                      key={rec.id}
                      className="rounded-3xl bg-white border border-stone-100 p-3.5 shadow-xs"
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xl ${theme.soft}`}
                        >
                          {type?.emoji ?? '📝'}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-stone-800">
                              {type?.name ?? rec.typeId}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {rec.createdBy && (
                                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-500">
                                  {rec.createdBy}
                                </span>
                              )}
                              <span className="text-[11px] text-stone-400">
                                {formatTime(rec.timestamp)}
                              </span>
                              {type && (
                                <button
                                  type="button"
                                  onClick={() => onEditRecord(rec, type)}
                                  className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                                  title="编辑"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  if (confirm('删除这条记录？')) onDeleteRecord(rec.id);
                                }}
                                className="rounded-lg p-1 text-stone-400 hover:bg-rose-50 hover:text-rose-500"
                                title="删除"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {tags.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {tags.map((tag, i) => (
                                <span
                                  key={i}
                                  className={`rounded-xl px-2.5 py-0.5 text-xs font-medium ${theme.soft} ${theme.text}`}
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}

                          {rec.note && (
                            <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                              {rec.note}
                            </p>
                          )}

                          {rec.photoDataUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewPhoto(rec.photoDataUrl!)}
                              className="mt-2 block"
                            >
                              <img
                                src={rec.photoDataUrl}
                                alt="记录照片"
                                className="h-20 w-20 rounded-2xl object-cover border border-stone-200"
                              />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <img
            src={previewPhoto}
            alt="放大预览"
            className="max-h-[85vh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
};

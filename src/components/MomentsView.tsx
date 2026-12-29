import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Mic,
  MicOff,
  Play,
  Plus,
  Radio,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CatProfile, GrowthMoment, MomentMediaItem, SyncConfig } from '../types';
import { getCatAgeLabel } from '../lib/helpers';
import { uploadGrowthPhoto } from '../lib/mediaStorage';
import { useVoiceInput } from '../lib/voice';

const MILESTONE_TAGS = [
  '卖萌时刻',
  '干饭瞬间',
  '第一次回家',
  '新技能',
  '睡觉姿势',
  '体重里程碑',
  '打疫苗/体检',
  '日常实况',
];

interface MomentsViewProps {
  cat: CatProfile;
  moments: GrowthMoment[];
  syncConfig?: SyncConfig;
  onAddMoment: (moment: Omit<GrowthMoment, 'id' | 'catId' | 'createdAt' | 'createdBy'>) => void;
  onDeleteMoment: (momentId: string) => void;
}

function hasRealThumb(item: MomentMediaItem): boolean {
  return Boolean(item.url && !item.url.includes('apple-touch-icon'));
}

/** 支持视频真实首帧预览 & 长按播放苹果实况图的媒体卡片 */
const LivePhotoCard: React.FC<{
  item: MomentMediaItem;
  onOpenLightbox: () => void;
}> = ({ item, onOpenLightbox }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playingLive, setPlayingLive] = useState(false);

  const startLive = () => {
    if (!item.videoUrl) return;
    setPlayingLive(true);
    window.setTimeout(() => {
      const v = videoRef.current;
      if (v) {
        v.currentTime = 0;
        v.play().catch(() => undefined);
      }
    }, 10);
  };

  const stopLive = () => {
    setPlayingLive(false);
    const v = videoRef.current;
    if (v) {
      v.pause();
      v.currentTime = 0;
    }
  };

  const useNativeVideoThumb = item.kind === 'video' && item.videoUrl && !hasRealThumb(item);

  return (
    <div
      className="relative aspect-square overflow-hidden rounded-2xl bg-stone-900/10 select-none cursor-pointer"
      onPointerDown={item.kind === 'live' ? startLive : undefined}
      onPointerUp={item.kind === 'live' ? stopLive : undefined}
      onPointerLeave={item.kind === 'live' ? stopLive : undefined}
      onPointerCancel={item.kind === 'live' ? stopLive : undefined}
      onClick={onOpenLightbox}
    >
      {item.kind === 'live' && playingLive && item.videoUrl ? (
        <video
          ref={videoRef}
          src={item.videoUrl}
          playsInline
          autoPlay
          loop
          className="h-full w-full object-cover"
        />
      ) : useNativeVideoThumb ? (
        <video
          src={`${item.videoUrl}#t=0.001`}
          preload="metadata"
          muted
          playsInline
          className="h-full w-full object-cover pointer-events-none bg-stone-900"
        />
      ) : (
        <img src={item.url} alt="成长瞬间" className="h-full w-full object-cover" />
      )}

      {item.kind === 'live' && (
        <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
          <Radio className={`h-3 w-3 ${playingLive ? 'text-amber-300 animate-pulse' : ''}`} />
          <span>{playingLive ? '播放中' : 'LIVE · 长按'}</span>
        </span>
      )}

      {item.kind === 'video' && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-stone-900 shadow-md">
            <Play className="h-5 w-5 fill-stone-900 ml-0.5" />
          </span>
        </span>
      )}
    </div>
  );
};

/** 全屏相册查看器：支持多图左右跟手滑动切换、页码/圆点指示、左右键切换与视频自动播放 */
const LightboxMediaViewer: React.FC<{
  items: MomentMediaItem[];
  initialIndex: number;
  onClose: () => void;
}> = ({ items, initialIndex, onClose }) => {
  const [index, setIndex] = useState(initialIndex);
  const [dragX, setDragX] = useState(0);
  const [mutedFallback, setMutedFallback] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);

  const item = items[index] ?? items[0];
  const total = items.length;

  const goPrev = () => setIndex((i) => Math.max(0, i - 1));
  const goNext = () => setIndex((i) => Math.min(total - 1, i + 1));

  const attemptAutoPlay = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    const p = v.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        v.muted = true;
        setMutedFallback(true);
        v.play().catch(() => undefined);
      });
    }
  };

  useEffect(() => {
    if (!item?.videoUrl) return;
    setMutedFallback(false);
    const t = window.setTimeout(attemptAutoPlay, 30);
    return () => window.clearTimeout(t);
  }, [item?.id, item?.videoUrl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total, onClose]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    swipedRef.current = false;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - touchStartRef.current.x;
    const dy = e.touches[0].clientY - touchStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
      swipedRef.current = true;
      // 边界阻尼感
      const atEdge = (index === 0 && dx > 0) || (index === total - 1 && dx < 0);
      setDragX(atEdge ? dx * 0.3 : dx);
    }
  };

  const handleTouchEnd = () => {
    if (Math.abs(dragX) > 48) {
      if (dragX < 0 && index < total - 1) goNext();
      else if (dragX > 0 && index > 0) goPrev();
    }
    setDragX(0);
    touchStartRef.current = null;
  };

  const handleToggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMutedFallback(v.muted);
    if (v.paused) v.play().catch(() => undefined);
  };

  if (!item) return null;

  return (
    <div
      onClick={() => {
        if (!swipedRef.current) onClose();
      }}
      onTouchStart={total > 1 ? handleTouchStart : undefined}
      onTouchMove={total > 1 ? handleTouchMove : undefined}
      onTouchEnd={total > 1 ? handleTouchEnd : undefined}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/94 p-4 select-none touch-pan-y"
    >
      {/* 顶部页码 + 关闭按钮 */}
      <div className="safe-top absolute left-0 right-0 top-0 z-20 flex items-center justify-between px-4 pt-4">
        <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
          {index + 1} / {total}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs active:scale-95"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* 左右切图快捷按钮（多图时显示） */}
      {total > 1 && index > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goPrev();
          }}
          className="absolute left-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs active:scale-90"
          aria-label="上一张"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}
      {total > 1 && index < total - 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goNext();
          }}
          className="absolute right-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs active:scale-90"
          aria-label="下一张"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}

      {/* 当前照片/视频（带跟手平移效果） */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-w-full max-h-[78vh] transition-transform duration-150 ease-out"
        style={{
          transform: dragX ? `translateX(${dragX}px)` : undefined,
          transitionDuration: dragX ? '0ms' : '180ms',
        }}
      >
        {item.videoUrl ? (
          <video
            key={item.id}
            ref={videoRef}
            src={item.videoUrl}
            poster={hasRealThumb(item) ? item.url : undefined}
            controls
            autoPlay
            playsInline
            preload="auto"
            loop={item.kind === 'live'}
            onLoadedData={attemptAutoPlay}
            className="max-h-[76vh] max-w-full rounded-2xl bg-black"
          />
        ) : (
          <img
            key={item.id}
            src={item.url}
            alt={`成长照片 ${index + 1}`}
            draggable={false}
            className="max-h-[78vh] max-w-full rounded-2xl object-contain"
          />
        )}
      </div>

      {/* 视频声音开关 */}
      {item.videoUrl && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={handleToggleMute}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-xs active:scale-95"
          >
            {mutedFallback ? <VolumeX className="h-3.5 w-3.5 text-amber-300" /> : <Volume2 className="h-3.5 w-3.5 text-emerald-300" />}
            <span>{mutedFallback ? '点此开启声音' : '声音已开启'}</span>
          </button>
        </div>
      )}

      {/* 底部指示圆点（多图时显示） */}
      {total > 1 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="safe-bottom absolute bottom-5 left-0 right-0 flex items-center justify-center gap-1.5 px-4"
        >
          {items.map((it, idx) => (
            <button
              key={it.id}
              type="button"
              onClick={() => setIndex(idx)}
              className={`h-1.5 rounded-full transition-all ${
                idx === index ? 'w-5 bg-white' : 'w-1.5 bg-white/40'
              }`}
              aria-label={`切换到第 ${idx + 1} 张`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

interface UploadTask {
  id: string;
  previewUrl?: string;
  sizeLabel: string;
  progress: number;
  error?: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

export const MomentsView: React.FC<MomentsViewProps> = ({
  cat,
  moments,
  syncConfig,
  onAddMoment,
  onDeleteMoment,
}) => {
  const [composerOpen, setComposerOpen] = useState(false);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [caption, setCaption] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [media, setMedia] = useState<MomentMediaItem[]>([]);
  const [uploadTasks, setUploadTasks] = useState<UploadTask[]>([]);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    items: MomentMediaItem[];
    index: number;
  } | null>(null);

  const uploading = uploadTasks.some((t) => !t.error && t.progress < 100);

  const captionBaseRef = useRef('');
  const captionVoice = useVoiceInput({
    onTranscript: (spoken) => {
      const prefix = captionBaseRef.current ? `${captionBaseRef.current} ` : '';
      setCaption(`${prefix}${spoken}`);
    },
  });

  const resetComposer = () => {
    setDate(new Date().toISOString().slice(0, 10));
    setCaption('');
    setSelectedTags([]);
    setMedia([]);
    setUploadTasks([]);
    setUploadMsg(null);
  };

  const updateTask = (taskId: string, patch: Partial<UploadTask>) => {
    setUploadTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t)));
  };

  const handlePhotoFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 20);
    e.target.value = '';
    if (!files.length) return;

    setUploadMsg(null);

    const batch = files.map((file) => {
      const id = `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const previewUrl = URL.createObjectURL(file);
      return { file, id, previewUrl };
    });

    setUploadTasks((prev) => [
      ...prev,
      ...batch.map((b) => ({
        id: b.id,
        previewUrl: b.previewUrl,
        sizeLabel: formatFileSize(b.file.size),
        progress: 5,
      })),
    ]);

    const queue = [...batch];
    const runWorker = async () => {
      while (queue.length > 0) {
        const item = queue.shift();
        if (!item) break;
        try {
          const res = await uploadGrowthPhoto(item.file, syncConfig, (pct) =>
            updateTask(item.id, { progress: pct })
          );
          setMedia((prev) => [
            ...prev,
            { id: item.id, kind: 'photo', url: res.url },
          ]);
          setUploadTasks((prev) => prev.filter((t) => t.id !== item.id));
        } catch (err) {
          const msg = err instanceof Error ? err.message : '照片上传失败';
          updateTask(item.id, { error: msg, progress: 0 });
          setUploadMsg(msg);
        } finally {
          URL.revokeObjectURL(item.previewUrl);
        }
      }
    };

    await Promise.all([runWorker(), runWorker(), runWorker()]);
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    if (uploadTasks.some((t) => t.error)) {
      setUploadMsg('有照片上传失败（标红卡片），请先点「移除」或重选后再发布');
      return;
    }
    if (!caption.trim() && media.length === 0) {
      setUploadMsg('请至少选择一张照片，或者写一句成长文案');
      return;
    }
    onAddMoment({
      date,
      caption: caption.trim(),
      tags: selectedTags.length ? selectedTags : undefined,
      media,
    });
    resetComposer();
    setComposerOpen(false);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* 顶部成长相册横幅 */}
      <div className="rounded-3xl bg-gradient-to-br from-orange-50 via-amber-50/70 to-rose-50/60 border border-orange-100 p-4 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-stone-900">
              📸 {cat.name} 的成长日记
            </h2>
            <p className="mt-0.5 text-xs text-stone-500">
              已珍藏 <span className="font-bold text-orange-600">{moments.length}</span> 个成长瞬间 · 自动高清压缩，全家同步
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetComposer();
              setComposerOpen(true);
            }}
            className="flex shrink-0 items-center gap-1 rounded-2xl bg-orange-500 px-3.5 py-2 text-xs font-bold text-white shadow-xs active:scale-95"
          >
            <Plus className="h-4 w-4" />
            <span>记成长</span>
          </button>
        </div>
      </div>

      {/* 成长时间线 */}
      {moments.length === 0 ? (
        <div className="rounded-3xl bg-white border border-stone-100 px-6 py-12 text-center shadow-xs">
          <div className="text-3xl mb-2">🐾</div>
          <div className="text-sm font-bold text-stone-800">还没有成长瞬间</div>
          <p className="mt-1 text-xs leading-relaxed text-stone-400">
            上传 {cat.name} 的可爱照片，配上一句当时的心情和日期，全家都能随时翻看它的长大轨迹。
          </p>
          <button
            type="button"
            onClick={() => {
              resetComposer();
              setComposerOpen(true);
            }}
            className="mt-4 rounded-2xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white active:scale-95"
          >
            发布第一条成长记录
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {moments.map((m) => {
            const ageThen = getCatAgeLabel(cat.birthday, new Date(m.date));
            return (
              <article
                key={m.id}
                className="rounded-3xl bg-white border border-stone-100 p-4 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-extrabold text-stone-900">{m.date}</span>
                    {ageThen && (
                      <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-orange-600">
                        {ageThen}
                      </span>
                    )}
                    {m.createdBy && (
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-500">
                        {m.createdBy}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('确定删除这条成长记录吗？')) onDeleteMoment(m.id);
                    }}
                    className="rounded-lg p-1 text-stone-400 hover:bg-rose-50 hover:text-rose-500"
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {m.caption && (
                  <p className="text-sm leading-relaxed text-stone-700 whitespace-pre-wrap">
                    {m.caption}
                  </p>
                )}

                {m.tags && m.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {m.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700"
                      >
                        # {tag}
                      </span>
                    ))}
                  </div>
                )}

                {m.media.length > 0 && (
                  <div
                    className={`grid gap-2 ${
                      m.media.length === 1
                        ? 'grid-cols-1'
                        : m.media.length === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-3'
                    }`}
                  >
                    {m.media.map((item, idx) => (
                      <LivePhotoCard
                        key={item.id}
                        item={item}
                        onOpenLightbox={() => setLightboxState({ items: m.media, index: idx })}
                      />
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* 发布成长记录弹窗 */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px]">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h2 className="text-base font-bold text-stone-900">记录 {cat.name} 的成长瞬间</h2>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {/* 日期 */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-600">记录日期</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm text-stone-800 outline-none focus:border-orange-400 focus:bg-white"
                />
              </div>

              {/* 文案 + 语音 */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-stone-600">成长文案</label>
                  <button
                    type="button"
                    onClick={() => {
                      if (!captionVoice.listening) captionBaseRef.current = caption.trim();
                      captionVoice.toggle();
                    }}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      captionVoice.listening
                        ? 'bg-rose-500 text-white animate-pulse'
                        : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {captionVoice.listening ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                    <span>{captionVoice.listening ? '停止语音' : '语音写文案'}</span>
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder={`记录 ${cat.name} 今天的有趣瞬间...`}
                  className="w-full resize-none rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-orange-400 focus:bg-white"
                />
              </div>

              {/* 照片上传区 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-stone-600">
                    成长照片（支持多选，自动高清压缩）
                  </label>
                  {media.length > 0 && (
                    <span className="text-[11px] font-medium text-orange-600">
                      已选 {media.length} 张
                    </span>
                  )}
                </div>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-orange-300 bg-orange-50/70 py-3.5 text-xs font-bold text-orange-700 active:scale-[0.98] transition">
                  <Camera className="h-4 w-4" />
                  <span>从相册添加照片（一次最多 20 张）</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploading}
                    onChange={handlePhotoFiles}
                    className="hidden"
                  />
                </label>

                <p className="text-[11px] leading-relaxed text-stone-400">
                  💡 选苹果实况图时，因 iOS 网页限制会自动取高清静帧保存（约 150KB/张，极速同步且免费空间够存 6,500+ 张）。
                </p>

                {uploadMsg && (
                  <div className="rounded-xl bg-stone-50 border border-stone-200 px-3 py-2 text-xs text-stone-600">
                    {uploadMsg}
                  </div>
                )}

                {(media.length > 0 || uploadTasks.length > 0) && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {media.map((item) => (
                      <div key={item.id} className="relative aspect-square rounded-2xl overflow-hidden border border-stone-200 bg-stone-900/10">
                        {item.kind === 'video' && item.videoUrl && !hasRealThumb(item) ? (
                          <video
                            src={`${item.videoUrl}#t=0.001`}
                            preload="metadata"
                            muted
                            playsInline
                            className="h-full w-full object-cover pointer-events-none bg-stone-900"
                          />
                        ) : (
                          <img src={item.url} alt="待发布" className="h-full w-full object-cover" />
                        )}
                        {item.kind !== 'photo' && (
                          <span className="absolute left-1.5 bottom-1.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[9px] font-bold text-white">
                            {item.kind === 'live' ? 'LIVE' : '视频'}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setMedia((prev) => prev.filter((x) => x.id !== item.id))}
                          className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    {uploadTasks.map((task) => (
                      <div
                        key={task.id}
                        className="relative aspect-square rounded-2xl overflow-hidden border border-stone-200 bg-stone-900/90 flex flex-col items-center justify-center p-2 text-center"
                      >
                        {task.previewUrl && (
                          <img
                            src={task.previewUrl}
                            alt="上传中"
                            className="absolute inset-0 h-full w-full object-cover opacity-40"
                          />
                        )}
                        <div className="relative z-10 w-full space-y-1">
                          {task.error ? (
                            <>
                              <div className="text-[10px] font-bold text-rose-300">上传失败</div>
                              <button
                                type="button"
                                onClick={() =>
                                  setUploadTasks((prev) => prev.filter((t) => t.id !== task.id))
                                }
                                className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] text-white"
                              >
                                移除
                              </button>
                            </>
                          ) : (
                            <>
                              <div className="text-xs font-bold text-white">{task.progress}%</div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                                <div
                                  className="h-full rounded-full bg-orange-400 transition-all duration-150"
                                  style={{ width: `${task.progress}%` }}
                                />
                              </div>
                              <div className="text-[9px] text-white/80">照片 · {task.sizeLabel}</div>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 里程碑标签 */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-stone-600">
                  成长标签（可选）
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {MILESTONE_TAGS.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? 'bg-orange-500 text-white'
                            : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        # {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={uploading}
                className="w-full rounded-2xl bg-orange-500 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 active:scale-[0.98]"
              >
                {uploading ? '上传处理中...' : '发布成长记录'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 大图 / 视频 / 实况全屏左右滑动查看 */}
      {lightboxState && (
        <LightboxMediaViewer
          items={lightboxState.items}
          initialIndex={lightboxState.index}
          onClose={() => setLightboxState(null)}
        />
      )}
    </div>
  );
};

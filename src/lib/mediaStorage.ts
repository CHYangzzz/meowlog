import { SyncConfig } from '../types';
import { compressImageFile } from './helpers';

const MEDIA_BUCKET = 'cat-moments';

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)?.[1] || 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/** 抽取视频首帧作为高清封面图 */
export function extractVideoThumbnail(file: File, maxDim = 720): Promise<string | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    const cleanup = () => URL.revokeObjectURL(url);

    video.onerror = () => {
      cleanup();
      resolve(undefined);
    };

    video.onloadeddata = () => {
      try {
        video.currentTime = Math.min(0.2, video.duration || 0);
      } catch {
        // ignore
      }
    };

    video.onseeked = () => {
      try {
        const w = video.videoWidth || 480;
        const h = video.videoHeight || 480;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
          cleanup();
          resolve(dataUrl);
          return;
        }
      } catch {
        // ignore
      }
      cleanup();
      resolve(undefined);
    };

    // 超时兜底
    window.setTimeout(() => {
      cleanup();
      resolve(undefined);
    }, 4000);
  });
}

/** 上传文件到 Supabase Storage（cat-moments 桶） */
async function uploadBlobToSupabase(
  blob: Blob,
  ext: string,
  config: SyncConfig
): Promise<string> {
  const base = config.supabaseUrl.replace(/\/+$/, '');
  const randomId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const folder = config.syncKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  const objectPath = `${folder}/${randomId}.${ext}`;

  const res = await fetch(`${base}/storage/v1/object/${MEDIA_BUCKET}/${objectPath}`, {
    method: 'POST',
    headers: {
      apikey: config.supabaseAnonKey,
      Authorization: `Bearer ${config.supabaseAnonKey}`,
      'Content-Type': blob.type || 'application/octet-stream',
      'x-upsert': 'false',
    },
    body: blob,
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`云相册上传失败 (${res.status}) ${detail.slice(0, 80)}`);
  }

  return `${base}/storage/v1/object/public/${MEDIA_BUCKET}/${objectPath}`;
}

export interface UploadedPhotoResult {
  url: string;
  storedInCloud: boolean;
}

/**
 * 上传照片（自动压缩并优先上传至 Supabase Storage；
 * 若 Storage 桶尚未开通，优雅降级为压缩后的内联图片以保证立即可用）
 */
export async function uploadGrowthPhoto(
  file: File,
  config?: SyncConfig
): Promise<UploadedPhotoResult> {
  const compressedDataUrl = await compressImageFile(file, 1080);

  if (config?.supabaseUrl && config?.supabaseAnonKey) {
    try {
      const blob = dataUrlToBlob(compressedDataUrl);
      const url = await uploadBlobToSupabase(blob, 'jpg', config);
      return { url, storedInCloud: true };
    } catch {
      // 降级为更紧凑的压缩图，避免撑爆状态体积
      const compact = await compressImageFile(file, 720);
      return { url: compact, storedInCloud: false };
    }
  }

  return { url: compressedDataUrl, storedInCloud: false };
}

export interface UploadedVideoResult {
  videoUrl: string;
  thumbUrl?: string;
}

/**
 * 上传视频或实况动态短片（最高支持 35MB，需 Supabase Storage cat-moments 桶）
 */
export async function uploadGrowthVideo(
  file: File,
  config?: SyncConfig
): Promise<UploadedVideoResult> {
  const maxBytes = 35 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('视频文件超过 35MB，请裁短一点再上传');
  }
  if (!config?.supabaseUrl || !config?.supabaseAnonKey) {
    throw new Error('上传视频需要先开启家庭云同步（Supabase Storage）');
  }

  const thumbUrl = await extractVideoThumbnail(file);
  const rawExt = file.name.split('.').pop()?.toLowerCase() || 'mp4';
  const ext = ['mp4', 'mov', 'm4v', 'webm'].includes(rawExt) ? rawExt : 'mp4';
  const videoUrl = await uploadBlobToSupabase(file, ext, config);
  return { videoUrl, thumbUrl };
}

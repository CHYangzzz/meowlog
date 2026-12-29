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

    // 超时兜底（避免 iOS 大视频首帧解码卡住上传流程）
    window.setTimeout(() => {
      cleanup();
      resolve(undefined);
    }, 1800);
  });
}

/** 使用 XMLHttpRequest 上传到 Supabase Storage（支持真实上传进度回调 0-100） */
function uploadBlobToSupabase(
  blob: Blob,
  ext: string,
  config: SyncConfig,
  onProgress?: (pct: number) => void
): Promise<string> {
  const base = config.supabaseUrl.replace(/\/+$/, '');
  const randomId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const folder = config.syncKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  const objectPath = `${folder}/${randomId}.${ext}`;
  const uploadUrl = `${base}/storage/v1/object/${MEDIA_BUCKET}/${objectPath}`;
  const publicUrl = `${base}/storage/v1/object/public/${MEDIA_BUCKET}/${objectPath}`;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl, true);
    xhr.setRequestHeader('apikey', config.supabaseAnonKey);
    xhr.setRequestHeader('Authorization', `Bearer ${config.supabaseAnonKey}`);
    xhr.setRequestHeader('Content-Type', blob.type || 'application/octet-stream');
    xhr.setRequestHeader('x-upsert', 'false');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve(publicUrl);
      } else {
        reject(new Error(`云相册上传失败 (${xhr.status}) ${(xhr.responseText || '').slice(0, 80)}`));
      }
    };

    xhr.onerror = () => reject(new Error('网络波动导致上传中断，请重试'));
    xhr.ontimeout = () => reject(new Error('上传超时，建议将长视频裁短或换更稳的网络重试'));
    xhr.timeout = 180000;
    xhr.send(blob);
  });
}

export interface UploadedPhotoResult {
  url: string;
  storedInCloud: boolean;
}

/**
 * 上传照片（优先压缩为高清 JPEG 上传至 Supabase Storage；
 * 若碰到 iPhone HEIC 或大图导致 Canvas 压缩失败，直接兜底上传原图，绝不丢照片）
 */
export async function uploadGrowthPhoto(
  file: File,
  config?: SyncConfig,
  onProgress?: (pct: number) => void
): Promise<UploadedPhotoResult> {
  onProgress?.(10);

  let compressedDataUrl: string | null = null;
  try {
    compressedDataUrl = await compressImageFile(file, 1080);
    onProgress?.(35);
  } catch {
    compressedDataUrl = null;
  }

  if (config?.supabaseUrl && config?.supabaseAnonKey) {
    try {
      const blob = compressedDataUrl ? dataUrlToBlob(compressedDataUrl) : file;
      const rawExt = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const ext = compressedDataUrl
        ? 'jpg'
        : ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'gif'].includes(rawExt)
        ? rawExt
        : 'jpg';
      const url = await uploadBlobToSupabase(blob, ext, config, (p) =>
        onProgress?.(35 + Math.round(p * 0.65))
      );
      return { url, storedInCloud: true };
    } catch {
      if (compressedDataUrl) {
        const compact = await compressImageFile(file, 720).catch(() => compressedDataUrl!);
        onProgress?.(100);
        return { url: compact, storedInCloud: false };
      }
      throw new Error(`照片「${file.name}」上传失败，请重试`);
    }
  }

  if (!compressedDataUrl) {
    throw new Error(`照片「${file.name}」格式暂不支持本地离线预览，请联网后上传`);
  }
  onProgress?.(100);
  return { url: compressedDataUrl, storedInCloud: false };
}

export interface UploadedVideoResult {
  videoUrl: string;
  thumbUrl?: string;
}

/**
 * 上传视频或实况动态短片（Supabase 免费版单文件上限 50MB，带真实进度回调）
 */
export async function uploadGrowthVideo(
  file: File,
  config?: SyncConfig,
  onProgress?: (pct: number) => void
): Promise<UploadedVideoResult> {
  const maxBytes = 50 * 1024 * 1024;
  if (file.size > maxBytes) {
    const mb = (file.size / 1024 / 1024).toFixed(1);
    throw new Error(`这段视频 ${mb}MB，超过免费云相册单文件 50MB 上限，请先在相册裁短一点`);
  }
  if (!config?.supabaseUrl || !config?.supabaseAnonKey) {
    throw new Error('上传视频需要先开启家庭云同步（Supabase Storage）');
  }

  const rawExt = file.name.split('.').pop()?.toLowerCase() || 'mp4';
  const ext = ['mp4', 'mov', 'm4v', 'webm'].includes(rawExt) ? rawExt : 'mp4';

  // 首帧缩略图与上传并行执行，不阻塞上传进度
  const [thumbUrl, videoUrl] = await Promise.all([
    extractVideoThumbnail(file),
    uploadBlobToSupabase(file, ext, config, onProgress),
  ]);
  return { videoUrl, thumbUrl };
}

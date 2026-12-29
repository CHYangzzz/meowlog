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

/** 从 Supabase Storage 删除已上传的成长照片（需 Storage delete 策略，失败静默忽略） */
export async function deleteCloudMediaUrls(
  urls: string[],
  config?: SyncConfig
): Promise<void> {
  if (!config?.supabaseUrl || !config?.supabaseAnonKey || urls.length === 0) return;
  const base = config.supabaseUrl.replace(/\/+$/, '');
  const marker = `/storage/v1/object/public/${MEDIA_BUCKET}/`;
  const prefixes = urls
    .map((u) => {
      const idx = u.indexOf(marker);
      return idx >= 0 ? decodeURIComponent(u.slice(idx + marker.length)) : null;
    })
    .filter((p): p is string => Boolean(p));

  if (prefixes.length === 0) return;
  try {
    await fetch(`${base}/storage/v1/object/${MEDIA_BUCKET}`, {
      method: 'DELETE',
      headers: {
        apikey: config.supabaseAnonKey,
        Authorization: `Bearer ${config.supabaseAnonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prefixes }),
    });
  } catch {
    // ignore cleanup error
  }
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
  originalBytes: number;
  uploadedBytes: number;
  compressed: boolean;
  skipReason?: string;
}

export interface VideoUploadCallbacks {
  onStage?: (stage: 'compressing' | 'uploading', sizeBytes?: number) => void;
  onProgress?: (pct: number) => void;
}

function pickMp4RecorderMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1.4D401E,mp4a.40.2',
    'video/mp4;codecs=avc1',
    'video/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore
    }
  }
  return null;
}

/**
 * 浏览器端硬件加速视频压缩（4K/高码率 -> 720p ~1.5Mbps MP4）
 * 注意：iOS Safari 限制非静音自动播放，因此静音重录可稳定压缩体积 80%+；
 * 若需要保留声音且系统拒绝播放，则安全回退原片并告知原因。
 */
async function compressVideoFile(
  file: File,
  onProgress?: (pct: number) => void,
  keepAudio = false
): Promise<{ blob: Blob; thumbUrl?: string } | { skipReason: string }> {
  const mimeType = pickMp4RecorderMime();
  if (!mimeType) return { skipReason: '当前浏览器不支持 MP4 编码压缩' };

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.playsInline = true;
  video.muted = !keepAudio;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.style.position = 'fixed';
  video.style.left = '-9999px';
  video.style.top = '-9999px';
  video.style.width = '1px';
  video.style.height = '1px';
  video.style.opacity = '0.01';
  document.body.appendChild(video);

  let audioCtx: AudioContext | null = null;
  let rafId = 0;

  const cleanup = () => {
    if (rafId) cancelAnimationFrame(rafId);
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      // ignore
    }
    video.remove();
    URL.revokeObjectURL(objectUrl);
    if (audioCtx) {
      audioCtx.close().catch(() => undefined);
      audioCtx = null;
    }
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('load timeout')), 8000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('video decode failed'));
      };
    });

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    if (!duration || duration > 90) {
      cleanup();
      return { skipReason: '超过 90 秒的长视频已直接传原片' };
    }

    const srcW = video.videoWidth || 1280;
    const srcH = video.videoHeight || 720;
    const maxLong = 1280;
    const maxShort = 720;
    const longSide = Math.max(srcW, srcH);
    const shortSide = Math.min(srcW, srcH);
    const scale = Math.min(1, maxLong / longSide, maxShort / shortSide);
    const outW = Math.max(2, Math.round((srcW * scale) / 2) * 2);
    const outH = Math.max(2, Math.round((srcH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function') {
      cleanup();
      return { skipReason: '当前设备不支持 Canvas 录屏压缩' };
    }

    const canvasStream = canvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    if (keepAudio) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          audioCtx = new AudioCtx();
          if (audioCtx.state === 'suspended') {
            await audioCtx.resume().catch(() => undefined);
          }
          const source = audioCtx.createMediaElementSource(video);
          const dest = audioCtx.createMediaStreamDestination();
          source.connect(dest);
          for (const t of dest.stream.getAudioTracks()) {
            tracks.push(t);
          }
        }
      } catch {
        // ignore audio capture failure
      }
    }

    try {
      await video.play();
    } catch {
      cleanup();
      return { skipReason: 'iOS 限制网页端有声重录，已自动回退传原片' };
    }

    const combinedStream = new MediaStream(tracks);
    const recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: 1_500_000,
      audioBitsPerSecond: 96_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    let thumbUrl: string | undefined;

    const resultBlob = await new Promise<Blob | null>((resolve) => {
      const hardTimeout = window.setTimeout(() => {
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {
          // ignore
        }
        resolve(null);
      }, Math.max(25000, duration * 2200));

      recorder.onerror = () => {
        window.clearTimeout(hardTimeout);
        resolve(null);
      };

      recorder.onstop = () => {
        window.clearTimeout(hardTimeout);
        resolve(new Blob(chunks, { type: 'video/mp4' }));
      };

      video.onended = () => {
        onProgress?.(100);
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {
          // ignore
        }
      };

      const drawLoop = () => {
        if (video.ended || recorder.state === 'inactive') return;
        ctx.drawImage(video, 0, 0, outW, outH);
        if (!thumbUrl && video.currentTime >= 0.05) {
          try {
            thumbUrl = canvas.toDataURL('image/jpeg', 0.78);
          } catch {
            // ignore
          }
        }
        if (duration > 0) {
          onProgress?.(Math.min(99, Math.round((video.currentTime / duration) * 100)));
        }
        rafId = requestAnimationFrame(drawLoop);
      };

      recorder.start(500);
      drawLoop();
    });

    cleanup();

    if (!resultBlob || resultBlob.size < 30_000 || resultBlob.size >= file.size * 0.88) {
      return { skipReason: '原视频已较紧凑，直接上传原片' };
    }

    return { blob: resultBlob, thumbUrl };
  } catch {
    cleanup();
    return { skipReason: '浏览器视频压缩受限，已自动回退原片上传' };
  }
}

/**
 * 上传视频或实况动态短片
 */
export async function uploadGrowthVideo(
  file: File,
  config?: SyncConfig,
  callbacks?: VideoUploadCallbacks & { autoCompress?: boolean }
): Promise<UploadedVideoResult> {
  if (!config?.supabaseUrl || !config?.supabaseAnonKey) {
    throw new Error('上传视频需要先开启家庭云同步（Supabase Storage）');
  }

  const autoCompress = callbacks?.autoCompress ?? false;
  let uploadBlob: Blob = file;
  let thumbUrl: string | undefined;
  let compressed = false;
  let skipReason: string | undefined;
  let ext = file.name.split('.').pop()?.toLowerCase() || 'mp4';
  if (!['mp4', 'mov', 'm4v', 'webm'].includes(ext)) ext = 'mp4';

  // 开启「极速静音压缩」时，在 iOS 上可稳定将 20MB+ 视频压至 2-3MB
  if (autoCompress && file.size > 4 * 1024 * 1024) {
    callbacks?.onStage?.('compressing', file.size);
    callbacks?.onProgress?.(1);
    const comp = await compressVideoFile(file, callbacks?.onProgress, false);
    if ('blob' in comp) {
      uploadBlob = comp.blob;
      thumbUrl = comp.thumbUrl;
      compressed = true;
      ext = 'mp4';
    } else {
      skipReason = comp.skipReason;
    }
  }

  const maxBytes = 50 * 1024 * 1024;
  if (uploadBlob.size > maxBytes) {
    const mb = (uploadBlob.size / 1024 / 1024).toFixed(1);
    throw new Error(`这段视频 ${mb}MB，超过免费云相册单文件 50MB 上限，请先在相册裁短一点`);
  }

  callbacks?.onStage?.('uploading', uploadBlob.size);
  callbacks?.onProgress?.(1);

  const [extractedThumb, videoUrl] = await Promise.all([
    thumbUrl ? Promise.resolve(thumbUrl) : extractVideoThumbnail(file),
    uploadBlobToSupabase(uploadBlob, ext, config, callbacks?.onProgress),
  ]);

  return {
    videoUrl,
    thumbUrl: extractedThumb,
    originalBytes: file.size,
    uploadedBytes: uploadBlob.size,
    compressed,
    skipReason,
  };
}

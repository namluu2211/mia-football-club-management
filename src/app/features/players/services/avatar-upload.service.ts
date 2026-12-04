import { Injectable } from '@angular/core';

export interface AvatarUploadResult {
  url: string;
  width?: number;
  height?: number;
  size: number;
  mime: string;
}

/** Scale (w, h) down so the longest side is at most `max`, preserving aspect ratio. Never upscales. */
export function computeTargetSize(width: number, height: number, max: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const longest = Math.max(width, height);
  if (longest <= max) return { width, height };
  const scale = max / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Avatar "upload": validates the picked image, downsizes it in the browser and returns a data URL
 * that is stored with the player record (no Storage bucket involved).
 *
 * Large phone photos are resized to at most {@link maxDimension}px and re-encoded, so a 1-5 MB photo
 * becomes a few tens of KB instead of being rejected, and the database record stays small.
 */
@Injectable({ providedIn: 'root' })
export class AvatarUploadService {
  /** Largest source file we are willing to decode (the result is always much smaller). */
  readonly maxSourceBytes = 10 * 1024 * 1024;
  /** Longest side of the stored avatar. */
  readonly maxDimension = 512;
  /** If resizing is impossible (no canvas), only files up to this size are stored as-is. */
  readonly maxRawBytes = 512 * 1024;
  readonly allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

  async uploadAvatar(file: File): Promise<AvatarUploadResult> {
    if (!file) throw new Error('No file provided');
    if (!this.allowedTypes.includes(file.type)) {
      throw new Error('Định dạng không hợp lệ. Chỉ hỗ trợ PNG, JPG, JPEG, WEBP');
    }
    if (file.size > this.maxSourceBytes) {
      throw new Error(`Ảnh quá lớn (${(file.size / 1024 / 1024).toFixed(1)}MB). Tối đa ${(this.maxSourceBytes / 1024 / 1024).toFixed(0)}MB`);
    }

    const original = await this.readFileAsDataUrl(file);
    const img = await this.loadImage(original).catch(() => null);
    if (!img) throw new Error('Không đọc được ảnh. Hãy thử ảnh khác');

    const target = computeTargetSize(img.width, img.height, this.maxDimension);
    const resized = this.resize(img, target.width, target.height, file.type);
    if (resized) {
      return { url: resized.url, size: this.approxBytes(resized.url), mime: resized.mime, width: target.width, height: target.height };
    }

    // Canvas unavailable: keep the original only if it is already small.
    if (file.size > this.maxRawBytes) {
      throw new Error(`Ảnh quá lớn (${Math.round(file.size / 1024)}KB). Tối đa ${(this.maxRawBytes / 1024).toFixed(0)}KB`);
    }
    return { url: original, size: file.size, mime: file.type, width: img.width, height: img.height };
  }

  private resize(img: HTMLImageElement, width: number, height: number, sourceMime: string): { url: string; mime: string } | null {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, width, height);
      // WebP keeps transparency and is small; fall back to JPEG (on white) where the browser cannot encode it.
      const webp = canvas.toDataURL('image/webp', 0.85);
      if (webp.startsWith('data:image/webp')) return { url: webp, mime: 'image/webp' };
      if (sourceMime === 'image/png') {
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
      }
      return { url: canvas.toDataURL('image/jpeg', 0.85), mime: 'image/jpeg' };
    } catch {
      return null;
    }
  }

  private approxBytes(dataUrl: string): number {
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    return Math.floor((base64.length * 3) / 4);
  }

  private readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không đọc được file'));
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });
  }

  private loadImage(dataUrl: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image load error'));
      img.src = dataUrl;
    });
  }
}

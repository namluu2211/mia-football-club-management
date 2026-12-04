import { AvatarUploadService, computeTargetSize } from '../avatar-upload.service';

describe('computeTargetSize', () => {
  it('scales the longest side down to the maximum, keeping the aspect ratio', () => {
    expect(computeTargetSize(2000, 1000, 512)).toEqual({ width: 512, height: 256 });
    expect(computeTargetSize(1000, 2000, 512)).toEqual({ width: 256, height: 512 });
    expect(computeTargetSize(3000, 3000, 512)).toEqual({ width: 512, height: 512 });
  });

  it('never upscales small images', () => {
    expect(computeTargetSize(200, 100, 512)).toEqual({ width: 200, height: 100 });
    expect(computeTargetSize(512, 512, 512)).toEqual({ width: 512, height: 512 });
  });

  it('never produces a zero-sized side for extreme aspect ratios', () => {
    const size = computeTargetSize(10000, 3, 512);
    expect(size.width).toBe(512);
    expect(size.height).toBeGreaterThanOrEqual(1);
  });

  it('returns 0x0 for invalid input', () => {
    expect(computeTargetSize(0, 100, 512)).toEqual({ width: 0, height: 0 });
    expect(computeTargetSize(100, -1, 512)).toEqual({ width: 0, height: 0 });
  });
});

describe('AvatarUploadService validation', () => {
  const service = new AvatarUploadService();
  const fileOf = (type: string, size: number) => {
    const f = new File(['x'], 'photo', { type });
    Object.defineProperty(f, 'size', { value: size });
    return f;
  };

  it('rejects when no file is provided', async () => {
    await expect(service.uploadAvatar(undefined as unknown as File)).rejects.toThrow('No file provided');
  });

  it('rejects unsupported formats with a readable message', async () => {
    await expect(service.uploadAvatar(fileOf('image/gif', 1000))).rejects.toThrow(/PNG, JPG, JPEG, WEBP/);
    await expect(service.uploadAvatar(fileOf('application/pdf', 1000))).rejects.toThrow(/PNG, JPG, JPEG, WEBP/);
  });

  it('rejects files above the source limit, and reports the size', async () => {
    await expect(service.uploadAvatar(fileOf('image/png', 11 * 1024 * 1024))).rejects.toThrow(/11\.0MB/);
  });

  it('no longer rejects a 1.3 MB photo up front (it is resized instead)', () => {
    // The old limit was 512 KB, which rejected typical phone photos such as a 1.26 MB PNG.
    expect(service.maxSourceBytes).toBeGreaterThan(1.3 * 1024 * 1024);
    expect(service.maxDimension).toBe(512);
  });
});

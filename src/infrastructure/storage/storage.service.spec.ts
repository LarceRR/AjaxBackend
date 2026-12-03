import { describe, expect, it, vi } from 'vitest';
import { StorageProvider, UploadedAvatar } from './storage.interface.js';
import { StorageService } from './storage.service.js';

class MockStorageProvider implements StorageProvider {
  uploadAvatar = vi.fn(async (file: Buffer): Promise<UploadedAvatar> => ({
    key: 'avatars/test.jpg',
    contentType: 'image/jpeg',
    size: file.length,
  }));
  deleteObject = vi.fn(async () => undefined);
  getReadSignedUrl = vi.fn(async () => 'https://example.test/signed');
  getObjectInfo = vi.fn(async (key: string) => ({ key }));
}

describe('StorageService', () => {
  it('accepts JPEG based on file signature', async () => {
    const provider = new MockStorageProvider();
    const service = new StorageService(provider);
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

    await expect(service.uploadAvatar(jpeg)).resolves.toMatchObject({
      contentType: 'image/jpeg',
    });
  });

  it('rejects SVG and other text formats', async () => {
    const service = new StorageService(new MockStorageProvider());
    await expect(
      service.uploadAvatar(
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
      ),
    ).rejects.toThrow('JPEG, PNG, or WebP');
  });

  it('rejects files larger than 5 MB', async () => {
    const service = new StorageService(new MockStorageProvider());
    await expect(
      service.uploadAvatar(Buffer.alloc(5 * 1024 * 1024 + 1)),
    ).rejects.toThrow('5 MB');
  });
});

import {
  Injectable,
  BadRequestException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { StorageProvider, UploadedAvatar } from './storage.interface.js';

export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

@Injectable()
export class StorageService {
  constructor(private readonly provider: StorageProvider) {}

  async uploadAvatar(file: Buffer): Promise<UploadedAvatar> {
    if (!file?.length) {
      throw new BadRequestException('Avatar file is empty');
    }
    if (file.length > AVATAR_MAX_BYTES) {
      throw new PayloadTooLargeException('Avatar must not exceed 5 MB');
    }

    const contentType = this.detectAvatarType(file);
    if (!contentType) {
      throw new BadRequestException('Avatar must be JPEG, PNG, or WebP');
    }

    return this.provider.uploadAvatar(file);
  }

  deleteObject(key: string): Promise<void> {
    return this.provider.deleteObject(key);
  }

  getReadSignedUrl(key: string, expiresInSeconds = 300): Promise<string> {
    return this.provider.getReadSignedUrl(key, expiresInSeconds);
  }

  getObjectInfo(key: string) {
    return this.provider.getObjectInfo(key);
  }

  private detectAvatarType(
    file: Buffer,
  ): 'image/jpeg' | 'image/png' | 'image/webp' | undefined {
    if (
      file.length >= 3 &&
      file[0] === 0xff &&
      file[1] === 0xd8 &&
      file[2] === 0xff
    ) {
      return 'image/jpeg';
    }
    if (
      file.length >= 8 &&
      file
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ) {
      return 'image/png';
    }
    if (
      file.length >= 12 &&
      file.subarray(0, 4).toString('ascii') === 'RIFF' &&
      file.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'image/webp';
    }
    return undefined;
  }
}

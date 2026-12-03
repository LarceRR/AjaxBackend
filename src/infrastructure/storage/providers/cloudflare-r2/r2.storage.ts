import { randomUUID } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { StorageConfig } from '../../../../config/configuration.types.js';
import {
  StorageProvider,
  StorageObjectInfo,
  UploadedAvatar,
} from '../../storage.interface.js';

@Injectable()
export class R2StorageProvider implements StorageProvider {
  private readonly client: S3Client;
  private readonly bucketName: string;

  constructor(config: StorageConfig) {
    if (
      !config.accountId ||
      !config.accessKeyId ||
      !config.secretAccessKey ||
      !config.bucketName
    ) {
      throw new Error('Cloudflare R2 configuration is incomplete');
    }

    this.bucketName = config.bucketName;
    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async uploadAvatar(file: Buffer): Promise<UploadedAvatar> {
    const contentType = this.detectAvatarType(file);
    if (!contentType) {
      throw new Error('Unsupported avatar format');
    }
    const extension =
      contentType === 'image/jpeg'
        ? 'jpg'
        : contentType === 'image/png'
          ? 'png'
          : 'webp';
    const key = `avatars/${randomUUID()}.${extension}`;

    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucketName,
          Key: key,
          Body: file,
          ContentType: contentType,
          ContentLength: file.length,
        }),
      );
      return { key, contentType, size: file.length };
    } catch (error) {
      throw this.storageError(error);
    }
  }

  async deleteObject(key: string): Promise<void> {
    if (!/^avatars\/[0-9a-f-]+\.(jpg|png|webp)$/i.test(key)) {
      throw new Error('Invalid avatar object key');
    }
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: this.bucketName, Key: key }),
      );
    } catch (error) {
      throw this.storageError(error);
    }
  }

  async getReadSignedUrl(key: string, expiresInSeconds = 300): Promise<string> {
    if (!/^avatars\/[0-9a-f-]+\.(jpg|png|webp)$/i.test(key)) {
      throw new Error('Invalid avatar object key');
    }
    try {
      return await getSignedUrl(
        this.client,
        new GetObjectCommand({ Bucket: this.bucketName, Key: key }),
        { expiresIn: expiresInSeconds },
      );
    } catch (error) {
      throw this.storageError(error);
    }
  }

  async getObjectInfo(key: string): Promise<StorageObjectInfo> {
    if (!/^avatars\/[0-9a-f-]+\.(jpg|png|webp)$/i.test(key)) {
      throw new Error('Invalid avatar object key');
    }
    try {
      const result = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucketName, Key: key }),
      );
      return {
        key,
        contentType: result.ContentType,
        size: result.ContentLength,
      };
    } catch (error) {
      throw this.storageError(error);
    }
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

  private storageError(error: unknown): ServiceUnavailableException {
    if (error instanceof S3ServiceException) {
      return new ServiceUnavailableException(
        `R2 operation failed: ${error.name}`,
      );
    }
    return new ServiceUnavailableException('R2 operation failed');
  }
}

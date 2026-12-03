import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  StorageProvider,
  StorageObjectInfo,
  UploadedAvatar,
} from '../storage.interface.js';

@Injectable()
export class DisabledStorageProvider implements StorageProvider {
  async uploadAvatar(): Promise<UploadedAvatar> {
    throw new ServiceUnavailableException('Object storage is disabled');
  }

  async deleteObject(): Promise<void> {
    throw new ServiceUnavailableException('Object storage is disabled');
  }

  async getReadSignedUrl(): Promise<string> {
    throw new ServiceUnavailableException('Object storage is disabled');
  }

  async getObjectInfo(): Promise<StorageObjectInfo> {
    throw new ServiceUnavailableException('Object storage is disabled');
  }
}

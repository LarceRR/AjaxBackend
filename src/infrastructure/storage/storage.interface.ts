export interface UploadedAvatar {
  key: string;
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  size: number;
}

export interface StorageObjectInfo {
  key: string;
  contentType?: string;
  size?: number;
}

export abstract class StorageProvider {
  abstract uploadAvatar(file: Buffer): Promise<UploadedAvatar>;
  abstract deleteObject(key: string): Promise<void>;
  abstract getReadSignedUrl(
    key: string,
    expiresInSeconds?: number,
  ): Promise<string>;
  abstract getObjectInfo(key: string): Promise<StorageObjectInfo>;
}

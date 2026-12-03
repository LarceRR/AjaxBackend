import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { StorageConfig } from '../../config/configuration.types.js';
import { R2StorageProvider } from './providers/cloudflare-r2/r2.storage.js';
import { DisabledStorageProvider } from './providers/disabled.storage.js';
import { StorageProvider } from './storage.interface.js';
import { StorageService } from './storage.service.js';

@Module({
  providers: [
    {
      provide: StorageProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const storage = config.getOrThrow<StorageConfig>('storage');
        return storage.provider === 'r2'
          ? new R2StorageProvider(storage)
          : new DisabledStorageProvider();
      },
    },
    StorageService,
  ],
  exports: [StorageService],
})
export class StorageModule {}

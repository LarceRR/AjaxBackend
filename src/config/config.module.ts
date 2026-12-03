import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import {
  applicationConfig,
  authConfig,
  databaseConfig,
  storageConfig,
} from './configuration.js';
import { validateEnvironment } from './env.validation.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: true,
      validate: validateEnvironment,
      load: [applicationConfig, databaseConfig, storageConfig, authConfig],
    }),
  ],
  exports: [ConfigModule],
})
export class AppConfigModule {}

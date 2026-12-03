import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import type { DatabaseConfig } from '../../config/configuration.types.js';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const database = config.getOrThrow<DatabaseConfig>('database');
        return {
          uri: database.uri,
          dbName: database.dbName,
          serverSelectionTimeoutMS: 10_000,
          connectTimeoutMS: 10_000,
          maxPoolSize: 10,
          minPoolSize: 1,
          autoIndex: config.get('application.nodeEnv') !== 'production',
          connectionFactory: (connection) => {
            connection.on('connected', () => {
              console.log('[Database] MongoDB connection established');
            });
            connection.on('disconnected', () => {
              console.warn('[Database] MongoDB connection lost');
            });
            connection.on('error', (error: Error) => {
              console.error(
                '[Database] MongoDB connection error',
                error.message,
              );
            });
            return connection;
          },
        };
      },
    }),
  ],
  exports: [MongooseModule],
})
export class DatabaseModule {}

import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module.js';
import { RbacService } from './modules/rbac/rbac.service.js';

async function bootstrap() {
  const userId = process.argv[2];
  if (!userId) {
    console.error('Usage: npm run rbac:bootstrap -- <existing-active-user-id>');
    process.exitCode = 1;
    return;
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const rbac = app.get(RbacService);
    const result = await rbac.bootstrapAdministrator(userId);
    Logger.log(`RBAC bootstrap completed for user ${userId}`, 'RbacBootstrap');
    console.log(JSON.stringify(result));
  } finally {
    await app.close();
  }
}

await bootstrap();

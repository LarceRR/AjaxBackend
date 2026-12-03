import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuthRateLimit } from './schemas/auth-rate-limit.schema.js';

@Injectable()
export class AuthRateLimitService {
  constructor(
    @InjectModel(AuthRateLimit.name)
    private readonly model: Model<AuthRateLimit>,
  ) {}
  async consume(key: string, limit: number, windowSeconds = 60): Promise<void> {
    const now = new Date();
    const resetAt = new Date(now.getTime() + windowSeconds * 1000);
    const doc = await this.model
      .findOneAndUpdate(
        { key, resetAt: { $gt: now } },
        { $inc: { count: 1 } },
        { returnDocument: 'after', upsert: false },
      )
      .exec();
    if (doc) {
      if (doc.count > limit)
        throw new HttpException(
          'Too many requests',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      return;
    }
    await this.model
      .updateOne(
        { key },
        { $set: { count: 1, resetAt, expiresAt: resetAt } },
        { upsert: true },
      )
      .exec();
  }
}

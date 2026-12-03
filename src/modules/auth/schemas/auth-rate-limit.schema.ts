import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
@Schema({ collection: 'auth_rate_limits', timestamps: false })
export class AuthRateLimit {
  @Prop({ required: true }) key!: string;
  @Prop({ required: true, default: 0 }) count!: number;
  @Prop({ required: true }) resetAt!: Date;
  @Prop({ required: true }) expiresAt!: Date;
}
export const AuthRateLimitSchema = SchemaFactory.createForClass(AuthRateLimit);
AuthRateLimitSchema.index({ key: 1 }, { unique: true });
AuthRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

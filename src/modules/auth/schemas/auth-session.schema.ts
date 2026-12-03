import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type AuthSessionDocument = HydratedDocument<AuthSession>;
export enum SessionStatus {
  ACTIVE = 'ACTIVE',
  REVOKED = 'REVOKED',
  EXPIRED = 'EXPIRED',
}

@Schema({ collection: 'auth_sessions', timestamps: true })
export class AuthSession {
  _id!: Types.ObjectId;
  @Prop({ required: true, type: Types.ObjectId, ref: 'User', index: true })
  userId!: Types.ObjectId;
  @Prop({ required: true, enum: ['mobile'], default: 'mobile' })
  clientType!: 'mobile';
  @Prop({
    required: true,
    enum: ['ios', 'android', 'unknown'],
    default: 'unknown',
  })
  platform!: 'ios' | 'android' | 'unknown';
  @Prop({ trim: true, maxlength: 120 }) deviceName?: string;
  @Prop({ trim: true, maxlength: 1024 }) userAgent?: string;
  @Prop({ trim: true, maxlength: 45 }) ipAddress?: string;
  @Prop({ required: true }) expiresAt!: Date;
  @Prop() lastUsedAt?: Date;
  @Prop() revokedAt?: Date;
  @Prop({ trim: true, maxlength: 100 }) revokeReason?: string;
  @Prop({ required: true, enum: SessionStatus, default: SessionStatus.ACTIVE })
  status!: SessionStatus;
  createdAt!: Date;
  updatedAt!: Date;
}
export const AuthSessionSchema = SchemaFactory.createForClass(AuthSession);
AuthSessionSchema.index({ userId: 1, status: 1 });
AuthSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

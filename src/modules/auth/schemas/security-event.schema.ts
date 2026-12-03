import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type SecurityEventDocument = HydratedDocument<SecurityEvent>;
@Schema({ collection: 'security_events', timestamps: true })
export class SecurityEvent {
  @Prop({ type: Types.ObjectId, ref: 'User', index: true })
  userId?: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'AuthSession', index: true })
  sessionId?: Types.ObjectId;
  @Prop({ required: true, index: true }) type!: string;
  @Prop({ trim: true, maxlength: 45 }) ipAddress?: string;
  @Prop({ trim: true, maxlength: 1024 }) userAgent?: string;
  @Prop({ type: Object, default: {} }) metadata!: Record<string, unknown>;
  createdAt!: Date;
}
export const SecurityEventSchema = SchemaFactory.createForClass(SecurityEvent);
SecurityEventSchema.index({ type: 1, createdAt: -1 });
SecurityEventSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 365 * 24 * 60 * 60 },
);

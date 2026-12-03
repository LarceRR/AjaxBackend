import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
export type RefreshIdempotencyDocument = HydratedDocument<RefreshIdempotency>;
@Schema({ collection: 'refresh_idempotency', timestamps: true })
export class RefreshIdempotency {
  @Prop({ required: true }) keyHash!: string;
  @Prop({ required: true, type: Types.ObjectId })
  originalTokenId!: Types.ObjectId;
  @Prop({ required: true, type: Types.ObjectId }) sessionId!: Types.ObjectId;
  @Prop({ required: true }) ciphertext!: string;
  @Prop({ required: true }) iv!: string;
  @Prop({ required: true }) authTag!: string;
  @Prop({ required: true }) expiresAt!: Date;
}
export const RefreshIdempotencySchema =
  SchemaFactory.createForClass(RefreshIdempotency);
RefreshIdempotencySchema.index({ keyHash: 1 }, { unique: true });
RefreshIdempotencySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

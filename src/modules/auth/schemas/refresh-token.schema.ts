import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type RefreshTokenDocument = HydratedDocument<RefreshToken>;
@Schema({ collection: 'refresh_tokens', timestamps: true })
export class RefreshToken {
  _id!: Types.ObjectId;
  @Prop({ required: true }) tokenHash!: string;
  @Prop({
    required: true,
    type: Types.ObjectId,
    ref: 'AuthSession',
    index: true,
  })
  sessionId!: Types.ObjectId;
  @Prop({ required: true, type: Types.ObjectId, ref: 'User', index: true })
  userId!: Types.ObjectId;
  @Prop({ required: true }) tokenFamilyId!: string;
  @Prop({ required: true }) expiresAt!: Date;
  @Prop() consumedAt?: Date;
  @Prop() revokedAt?: Date;
  @Prop({ type: Types.ObjectId }) replacedByTokenId?: Types.ObjectId;
  createdAt!: Date;
  updatedAt!: Date;
}
export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);
RefreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
RefreshTokenSchema.index({ sessionId: 1, consumedAt: 1, revokedAt: 1 });
RefreshTokenSchema.index({ tokenFamilyId: 1 });
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

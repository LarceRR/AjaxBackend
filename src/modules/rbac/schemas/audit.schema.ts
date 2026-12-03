import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type RbacAuditDocument = HydratedDocument<RbacAudit>;

@Schema({ collection: 'rbac_audit', timestamps: true })
export class RbacAudit {
  _id!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, required: false }) actorUserId?: Types.ObjectId;
  @Prop({ required: true }) action!: string;
  @Prop({ required: true }) objectType!: string;
  @Prop({ required: true }) objectId!: string;
  @Prop({ type: Object, default: {} }) previous?: unknown;
  @Prop({ type: Object, default: {} }) next?: unknown;
  @Prop({ maxlength: 500 }) reason?: string;
  @Prop() requestId?: string;
  createdAt!: Date;
  updatedAt!: Date;
}

export const RbacAuditSchema = SchemaFactory.createForClass(RbacAudit);
RbacAuditSchema.index({ createdAt: -1 });
RbacAuditSchema.index({ actorUserId: 1, createdAt: -1 });

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type RbacGroupDocument = HydratedDocument<RbacGroup>;

@Schema({ collection: 'rbac_groups', timestamps: true })
export class RbacGroup {
  _id!: Types.ObjectId;
  @Prop({
    required: true,
    trim: true,
    lowercase: true,
    match: /^[a-z][a-z0-9_-]*$/,
  })
  code!: string;
  @Prop({ required: true, trim: true, maxlength: 120 }) name!: string;
  @Prop({ required: true, trim: true, maxlength: 1000, default: '' })
  description!: string;
  @Prop({ type: [Types.ObjectId], default: [] }) permissionIds!: Types.ObjectId[];
  @Prop({ type: [Types.ObjectId], default: [] }) parentGroupIds!: Types.ObjectId[];
  @Prop({ required: true, default: false }) isSystem!: boolean;
  @Prop({ required: true, default: true }) isActive!: boolean;
  createdAt!: Date;
  updatedAt!: Date;
}

export const RbacGroupSchema = SchemaFactory.createForClass(RbacGroup);
RbacGroupSchema.index({ code: 1 }, { unique: true });
RbacGroupSchema.index({ isActive: 1 });

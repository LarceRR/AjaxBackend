import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type PermissionDocument = HydratedDocument<Permission>;

@Schema({ collection: 'rbac_permissions', timestamps: true })
export class Permission {
  _id!: import('mongoose').Types.ObjectId;
  @Prop({
    required: true,
    trim: true,
    lowercase: true,
    match: /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+$/,
  })
  code!: string;
  @Prop({ required: true, trim: true, maxlength: 120 }) name!: string;
  @Prop({ required: true, trim: true, maxlength: 1000 }) description!: string;
  @Prop({ required: true, default: true }) isActive!: boolean;
  createdAt!: Date;
  updatedAt!: Date;
}

export const PermissionSchema = SchemaFactory.createForClass(Permission);
PermissionSchema.index({ code: 1 }, { unique: true });
PermissionSchema.index({ isActive: 1 });

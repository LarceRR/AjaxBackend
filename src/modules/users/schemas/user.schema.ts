import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type UserDocument = HydratedDocument<User>;
export enum UserStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  DELETED = 'DELETED',
}

@Schema({ collection: 'users', timestamps: true })
export class User {
  _id!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 64 }) username!: string;
  @Prop({ required: true, lowercase: true, trim: true, maxlength: 64 })
  usernameNormalized!: string;
  @Prop({ required: true }) passwordHash!: string;
  @Prop({ required: true, trim: true, maxlength: 120 }) displayName!: string;
  @Prop({ trim: true, lowercase: true, maxlength: 254 }) email?: string;
  @Prop({ required: true, enum: UserStatus, default: UserStatus.ACTIVE })
  status!: UserStatus;
  @Prop({ required: true, default: () => new Date() }) passwordChangedAt!: Date;
  @Prop({ type: [Types.ObjectId], default: [] })
  groupIds!: Types.ObjectId[];
  @Prop({
    type: [
      {
        permissionId: { type: String, required: true },
        effect: { type: String, enum: ['allow', 'deny'], required: true },
        grantedBy: { type: String, required: true },
        reason: { type: String, maxlength: 500 },
        createdAt: { type: Date, required: true, default: () => new Date() },
        updatedAt: { type: Date, required: true, default: () => new Date() },
        _id: false,
      },
    ],
    default: [],
  })
  permissionOverrides!: {
    permissionId: string;
    effect: 'allow' | 'deny';
    grantedBy: string;
    reason?: string;
    createdAt: Date;
    updatedAt: Date;
  }[];
  createdAt!: Date;
  updatedAt!: Date;
}
export const UserSchema = SchemaFactory.createForClass(User);
UserSchema.index({ usernameNormalized: 1 }, { unique: true });
UserSchema.index({ status: 1 });

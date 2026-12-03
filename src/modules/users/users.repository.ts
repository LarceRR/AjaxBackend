import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema.js';

@Injectable()
export class UsersRepository {
  constructor(@InjectModel(User.name) private readonly model: Model<User>) {}
  create(data: Partial<User>, session?: ClientSession): Promise<UserDocument> {
    return this.model
      .create([data], session ? { session } : {})
      .then((rows) => rows[0]);
  }
  findById(id: string): Promise<UserDocument | null> {
    return this.model.findById(id).exec();
  }
  findByNormalizedUsername(
    usernameNormalized: string,
  ): Promise<UserDocument | null> {
    return this.model.findOne({ usernameNormalized }).exec();
  }
  updatePassword(
    id: string,
    passwordHash: string,
    session: ClientSession,
    expectedPasswordHash?: string,
  ): Promise<UserDocument | null> {
    const filter: Record<string, unknown> = { _id: id };
    if (expectedPasswordHash) filter.passwordHash = expectedPasswordHash;
    return this.model
      .findOneAndUpdate(
        filter,
        { $set: { passwordHash, passwordChangedAt: new Date() } },
        { returnDocument: 'after', session },
      )
      .exec();
  }
  duplicateUsernameError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      (error as { code?: number }).code === 11000
    );
  }
  toConflict(): ConflictException {
    return new ConflictException('Username is already in use');
  }
}

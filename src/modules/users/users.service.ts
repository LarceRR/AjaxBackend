import { Injectable } from '@nestjs/common';
import { ClientSession } from 'mongoose';
import { User, UserDocument, UserStatus } from './schemas/user.schema.js';
import { UsersRepository } from './users.repository.js';

export const normalizeUsername = (value: string): string =>
  value.trim().toLowerCase();

export function validateUsername(value: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{2,63}$/.test(normalizeUsername(value));
}

@Injectable()
export class UsersService {
  constructor(private readonly repository: UsersRepository) {}
  create(data: Partial<User>, session?: ClientSession): Promise<UserDocument> {
    return this.repository.create(data, session);
  }
  findById(id: string): Promise<UserDocument | null> {
    return this.repository.findById(id);
  }
  findByUsername(username: string): Promise<UserDocument | null> {
    return this.repository.findByNormalizedUsername(
      normalizeUsername(username),
    );
  }
  updatePassword(
    id: string,
    hash: string,
    session: ClientSession,
    expectedPasswordHash?: string,
  ): Promise<UserDocument | null> {
    return this.repository.updatePassword(
      id,
      hash,
      session,
      expectedPasswordHash,
    );
  }
  isActive(user: UserDocument): boolean {
    return user.status === UserStatus.ACTIVE;
  }
  duplicateUsernameError(error: unknown): boolean {
    return this.repository.duplicateUsernameError(error);
  }
  toConflict(): Error {
    return this.repository.toConflict();
  }
}

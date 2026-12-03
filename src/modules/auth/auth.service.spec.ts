import { describe, expect, it } from 'vitest';
import { normalizeUsername, validateUsername } from '../users/users.service.js';

describe('authentication username normalization', () => {
  it('normalizes username consistently', () => {
    expect(normalizeUsername('  Resident01  ')).toBe('resident01');
  });
  it('accepts supported usernames', () => {
    expect(validateUsername('resident01')).toBe(true);
  });
  it('rejects invalid usernames', () => {
    expect(validateUsername('x')).toBe(false);
    expect(validateUsername('resident name')).toBe(false);
  });
});

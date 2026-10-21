import { describe, it, expect } from 'vitest';
import {
  adminSupportQuerySchema,
  supportMessageSchema,
  updateSupportMessageSchema,
  MAX_SUPPORT_MESSAGE_LENGTH,
} from '../support';

const UUID = '11111111-1111-4111-8111-111111111111';

describe('supportMessageSchema', () => {
  it('accepts a guest message and normalises the email', () => {
    const parsed = supportMessageSchema.safeParse({
      category: 'withdrawal',
      message: '  Quiero desistir  ',
      email: ' Ana@Example.com ',
      token: 't',
    });
    expect(parsed.success && parsed.data).toEqual({
      category: 'withdrawal',
      message: 'Quiero desistir',
      email: 'ana@example.com',
      token: 't',
    });
  });

  it('allows a missing email (the route decides if it is required)', () => {
    expect(supportMessageSchema.safeParse({ category: 'bug', message: 'x', token: 't' }).success).toBe(true);
  });

  it('rejects unknown categories, blank or oversized messages, bad emails and empty tokens', () => {
    const base = { category: 'bug', message: 'x', token: 't' };
    expect(supportMessageSchema.safeParse({ ...base, category: 'refund' }).success).toBe(false);
    expect(supportMessageSchema.safeParse({ ...base, message: '   ' }).success).toBe(false);
    expect(supportMessageSchema.safeParse({ ...base, message: 'a'.repeat(MAX_SUPPORT_MESSAGE_LENGTH + 1) }).success).toBe(false);
    expect(supportMessageSchema.safeParse({ ...base, email: 'nope' }).success).toBe(false);
    expect(supportMessageSchema.safeParse({ ...base, token: '' }).success).toBe(false);
  });
});

describe('admin support schemas', () => {
  it('defaults the status filter to open and rejects unknown ones', () => {
    expect(adminSupportQuerySchema.parse({})).toEqual({ status: 'open' });
    expect(adminSupportQuerySchema.safeParse({ status: 'spam' }).success).toBe(false);
  });

  it('only allows moving a message to answered or closed', () => {
    expect(updateSupportMessageSchema.safeParse({ id: UUID, status: 'answered' }).success).toBe(true);
    expect(updateSupportMessageSchema.safeParse({ id: UUID, status: 'open' }).success).toBe(false);
    expect(updateSupportMessageSchema.safeParse({ id: 'x', status: 'closed' }).success).toBe(false);
  });
});

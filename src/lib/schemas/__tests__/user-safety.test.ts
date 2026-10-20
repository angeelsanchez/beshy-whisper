import { describe, it, expect } from 'vitest';
import {
  createReportSchema,
  blockUserSchema,
  userIdParamSchema,
  adminReportsQuerySchema,
  updateReportSchema,
  MAX_REPORT_DETAILS_LENGTH,
} from '../user-safety';

const ID = '11111111-1111-4111-8111-111111111111';

describe('user-safety schemas', () => {
  it('createReportSchema accepts a valid report and trims details', () => {
    const parsed = createReportSchema.safeParse({ targetUserId: ID, entryId: ID, reason: 'acoso', details: '  hola ' });
    expect(parsed.success && parsed.data.details).toBe('hola');
  });

  it('createReportSchema rejects unknown reasons, bad ids and long details', () => {
    expect(createReportSchema.safeParse({ targetUserId: ID, reason: 'otra' }).success).toBe(false);
    expect(createReportSchema.safeParse({ targetUserId: 'x', reason: 'spam' }).success).toBe(false);
    expect(
      createReportSchema.safeParse({ targetUserId: ID, reason: 'spam', details: 'a'.repeat(MAX_REPORT_DETAILS_LENGTH + 1) }).success,
    ).toBe(false);
  });

  it('blockUserSchema and userIdParamSchema require uuids', () => {
    expect(blockUserSchema.safeParse({ targetUserId: ID }).success).toBe(true);
    expect(blockUserSchema.safeParse({ targetUserId: '1' }).success).toBe(false);
    expect(userIdParamSchema.safeParse(ID).success).toBe(true);
    expect(userIdParamSchema.safeParse('abc').success).toBe(false);
  });

  it('adminReportsQuerySchema defaults to open', () => {
    const parsed = adminReportsQuerySchema.safeParse({});
    expect(parsed.success && parsed.data.status).toBe('open');
    expect(adminReportsQuerySchema.safeParse({ status: 'nope' }).success).toBe(false);
  });

  it('updateReportSchema defaults hideEntry to false and rejects open', () => {
    const parsed = updateReportSchema.safeParse({ reportId: ID, status: 'reviewed' });
    expect(parsed.success && parsed.data.hideEntry).toBe(false);
    expect(updateReportSchema.safeParse({ reportId: ID, status: 'open' }).success).toBe(false);
  });
});

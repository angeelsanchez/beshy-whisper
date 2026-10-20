import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetServerSession, mockRequireMinPlan, mockTrack, mockGet, mockReplace } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockRequireMinPlan: vi.fn(),
  mockTrack: vi.fn(),
  mockGet: vi.fn(),
  mockReplace: vi.fn(),
}));

vi.mock('next-auth', () => ({ getServerSession: mockGetServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/entitlements', () => ({ requireMinPlan: mockRequireMinPlan }));
vi.mock('@/lib/product-events', () => ({ track: mockTrack }));
vi.mock('@/lib/guided-questions', () => ({
  getUserGuidedQuestions: mockGet,
  replaceUserGuidedQuestions: mockReplace,
}));

import { GET, PUT } from '../route';

const SESSION = { user: { id: 'user-1' } };
const URL = 'http://localhost/api/user/guided-questions';
const getRequest = new NextRequest(URL);

function putRequest(body: string): NextRequest {
  return new NextRequest(URL, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body });
}

const validBody = JSON.stringify({ franja: 'DIA', questions: [{ prompt: 'Mi intención', lines: 2 }] });

describe('/api/user/guided-questions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue(SESSION);
    mockRequireMinPlan.mockResolvedValue(true);
  });

  describe('GET', () => {
    it('returns 401 without session', async () => {
      mockGetServerSession.mockResolvedValue(null);
      expect((await GET(getRequest)).status).toBe(401);
    });

    it('returns the stored questions to Pro users', async () => {
      const questions = { DIA: [{ prompt: 'Mi intención', lines: 2 }], NOCHE: [] };
      mockGet.mockResolvedValue(questions);
      const res = await GET(getRequest);
      expect(mockRequireMinPlan).toHaveBeenCalledWith('user-1', 'pro');
      expect(await res.json()).toEqual({ questions, canEdit: true });
    });

    it('returns no custom questions and canEdit false below Pro', async () => {
      mockRequireMinPlan.mockResolvedValue(false);
      const res = await GET(getRequest);
      expect(mockGet).not.toHaveBeenCalled();
      expect(await res.json()).toEqual({ questions: { DIA: [], NOCHE: [] }, canEdit: false });
      expect(mockTrack).not.toHaveBeenCalled();
    });

    it('returns 500 when the questions cannot be read', async () => {
      mockGet.mockResolvedValue(null);
      expect((await GET(getRequest)).status).toBe(500);
    });
  });

  describe('PUT', () => {
    it('returns 401 without session', async () => {
      mockGetServerSession.mockResolvedValue(null);
      expect((await PUT(putRequest(validBody))).status).toBe(401);
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('returns 403 with upgradeRequired and tracks the paywall below Pro', async () => {
      mockRequireMinPlan.mockResolvedValue(false);
      const res = await PUT(putRequest(validBody));
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ upgradeRequired: true });
      expect(mockTrack).toHaveBeenCalledWith('user-1', 'paywall_viewed', { feature: 'custom_guided_questions' });
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('returns 400 for malformed JSON', async () => {
      expect((await PUT(putRequest('{nope'))).status).toBe(400);
    });

    it.each([
      ['unknown franja', { franja: 'SEMANA', questions: [] }],
      ['more than five questions', { franja: 'DIA', questions: Array.from({ length: 6 }, () => ({ prompt: 'P', lines: 1 })) }],
      ['prompt over 120 characters', { franja: 'DIA', questions: [{ prompt: 'x'.repeat(121), lines: 1 }] }],
      ['lines out of range', { franja: 'DIA', questions: [{ prompt: 'P', lines: 4 }] }],
    ])('returns 400 for %s', async (_label, body) => {
      const res = await PUT(putRequest(JSON.stringify(body)));
      expect(res.status).toBe(400);
      expect(await res.json()).toHaveProperty('details');
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('saves the questions for the session user only', async () => {
      mockReplace.mockResolvedValue(true);
      const res = await PUT(putRequest(validBody));
      expect(res.status).toBe(200);
      expect(mockReplace).toHaveBeenCalledWith({
        userId: 'user-1',
        franja: 'DIA',
        questions: [{ prompt: 'Mi intención', lines: 2 }],
      });
      expect(await res.json()).toEqual({ franja: 'DIA', questions: [{ prompt: 'Mi intención', lines: 2 }] });
    });

    it('ignores a userId smuggled in the body', async () => {
      mockReplace.mockResolvedValue(true);
      await PUT(putRequest(JSON.stringify({ franja: 'NOCHE', questions: [], userId: 'victim' })));
      expect(mockReplace).toHaveBeenCalledWith({ userId: 'user-1', franja: 'NOCHE', questions: [] });
    });

    it('returns 500 when saving fails', async () => {
      mockReplace.mockResolvedValue(false);
      expect((await PUT(putRequest(validBody))).status).toBe(500);
    });
  });
});

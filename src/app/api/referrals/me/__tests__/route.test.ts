import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockSession, mockSummary, mockDashboard, mockEnsure } = vi.hoisted(() => ({
  mockSession: vi.fn(),
  mockSummary: vi.fn(),
  mockDashboard: vi.fn(),
  mockEnsure: vi.fn(),
}));

vi.mock('next-auth', () => ({ getServerSession: mockSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/affiliate-reports', () => ({
  getUserReferralSummary: mockSummary,
  getAffiliateDashboard: mockDashboard,
  ensureUserReferralCode: mockEnsure,
}));

import { GET, POST } from '../route';

const request = new NextRequest('http://localhost/api/referrals/me');

describe('/api/referrals/me', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSession.mockResolvedValue({ user: { id: 'u1' } });
  });

  it('requires a session', async () => {
    mockSession.mockResolvedValue(null);
    expect((await GET(request)).status).toBe(401);
    expect((await POST(request)).status).toBe(401);
  });

  it('returns the summary with an invite url and affiliate dashboard', async () => {
    mockSummary.mockResolvedValue({ inviteCode: 'AMIGO-ABC123', invitedActivated: 1, rewardsThisYear: 1, rewardsCap: 6, rewardActiveUntil: null });
    mockDashboard.mockResolvedValue(null);
    const json = await (await GET(request)).json();
    expect(json.inviteUrl).toMatch(/\/\?ref=AMIGO-ABC123$/);
    expect(json.affiliate).toBeNull();
    expect(mockSummary).toHaveBeenCalledWith('u1');
  });

  it('returns a null url without a code', async () => {
    mockSummary.mockResolvedValue({ inviteCode: null });
    mockDashboard.mockResolvedValue(null);
    expect((await (await GET(request)).json()).inviteUrl).toBeNull();
  });

  it('creates the invite code on POST', async () => {
    mockEnsure.mockResolvedValue('AMIGO-NEW123');
    const json = await (await POST(request)).json();
    expect(json.inviteCode).toBe('AMIGO-NEW123');
    expect(mockEnsure).toHaveBeenCalledWith('u1');
  });

  it('returns 500 when the code cannot be created', async () => {
    mockEnsure.mockResolvedValue(null);
    expect((await POST(request)).status).toBe(500);
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockGetServerSession = vi.fn();
const mockRequireMinPlan = vi.fn();

vi.mock('next-auth', () => ({ getServerSession: () => mockGetServerSession() }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/entitlements', () => ({ requireMinPlan: () => mockRequireMinPlan() }));
vi.mock('@/lib/product-events', () => ({ track: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock('@/utils/puppeteer-helpers', () => ({
  fetchAvatarAsDataUri: vi.fn(),
  getCachedLogo: vi.fn(),
  processLogoSVG: vi.fn(),
  createAvatarHTML: vi.fn(),
  launchPuppeteerBrowser: vi.fn(),
  loadPageWithFonts: vi.fn(),
  loadTwemoji: vi.fn(),
  BRAND_COLORS: {},
}));

import { POST } from '../route';

const mockSession = {
  user: { id: '550e8400-e29b-41d4-a716-446655440000', role: 'user' },
  expires: new Date(Date.now() + 86400000).toISOString(),
};

const validBody = {
  entries: [{ id: '1', mensaje: 'hola', fecha: '2026-01-01', franja: 'DIA' }],
  userName: 'Test',
  userId: 'u1',
  isDay: true,
  bsyId: 'BSY001',
};

function makeRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/generate-pdf', { method: 'POST', body: JSON.stringify(body) });
}

describe('POST /api/generate-pdf', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 without session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(401);
  });

  it('returns 403 with upgradeRequired for a free-plan user', async () => {
    mockGetServerSession.mockResolvedValue(mockSession);
    mockRequireMinPlan.mockResolvedValue(false);
    const res = await POST(makeRequest(validBody));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.upgradeRequired).toBe(true);
  });

  it('returns 400 for invalid body once past the plan gate', async () => {
    mockGetServerSession.mockResolvedValue(mockSession);
    mockRequireMinPlan.mockResolvedValue(true);
    const res = await POST(makeRequest({ ...validBody, entries: [] }));
    expect(res.status).toBe(400);
  });
});

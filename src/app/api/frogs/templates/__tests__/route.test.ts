import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({ getServerSession: vi.fn(), requireMinPlan: vi.fn() }));

vi.mock('next-auth/next', () => ({ getServerSession: mocks.getServerSession }));
vi.mock('@/app/api/auth/[...nextauth]/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/entitlements', () => ({ requireMinPlan: mocks.requireMinPlan }));
vi.mock('@/lib/product-events', () => ({ track: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { GET } from '../route';
import { session } from '@/app/api/frogs/__tests__/route-test-utils';
import { FROG_BARRIERS } from '@/data/frog-templates';

const get = (query = '') => GET(new NextRequest(`http://localhost/api/frogs/templates${query}`));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerSession.mockResolvedValue(session);
  mocks.requireMinPlan.mockResolvedValue(true);
});

describe('GET /api/frogs/templates', () => {
  it('requires a session and a known barrier', async () => {
    expect((await get('?barrier=pereza')).status).toBe(400);
    mocks.getServerSession.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
  });

  it('is Plus-only', async () => {
    mocks.requireMinPlan.mockResolvedValue(false);
    expect((await get()).status).toBe(403);
  });

  it('returns all templates or just one', async () => {
    expect((await (await get()).json()).templates).toHaveLength(FROG_BARRIERS.length);
    const one = (await (await get('?barrier=miedo')).json()).templates;
    expect(one).toHaveLength(1);
    expect(one[0].barrier).toBe('miedo');
  });

  it('returns 500 when the plan lookup fails', async () => {
    mocks.requireMinPlan.mockRejectedValue(new Error('x'));
    expect((await get()).status).toBe(500);
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';

const store = vi.hoisted(() => ({
  areHabitPartners: vi.fn(),
  createShare: vi.fn(),
  deleteShare: vi.fn(),
  getFrogsForUsersOnDate: vi.fn(),
  getShareForUser: vi.fn(),
  getPartnerSummaries: vi.fn(),
  listHabitPartners: vi.fn(),
  updateShare: vi.fn(),
}));
const mockRequireMinPlan = vi.hoisted(() => vi.fn());

vi.mock('@/lib/frogs-store', () => store);
vi.mock('@/lib/entitlements', () => ({ requireMinPlan: mockRequireMinPlan }));
vi.mock('@/utils/date-helpers', () => ({ getTodayDate: () => '2026-10-20' }));

import { endMyShare, getShareOverview, inviteToShare, updateMyShare } from '@/lib/frog-share';

const pending = { id: 's1', owner_id: 'owner', partner_id: 'partner', status: 'pending', owner_shares_content: true, partner_shares_content: false };
const accepted = { ...pending, status: 'accepted' };

beforeEach(() => {
  vi.clearAllMocks();
  store.getPartnerSummaries.mockImplementation(async (ids: string[]) => ids.map((id) => ({ id, name: `N-${id}` })));
  mockRequireMinPlan.mockResolvedValue(true);
  store.getFrogsForUsersOnDate.mockResolvedValue(new Map());
});

describe('getShareOverview', () => {
  it('lists candidates when there is no share and the user can invite', async () => {
    store.getShareForUser.mockResolvedValue(null);
    store.listHabitPartners.mockResolvedValue([{ id: 'p', name: 'P' }]);
    expect(await getShareOverview('owner', true)).toEqual({ share: null, candidates: [{ id: 'p', name: 'P' }] });
    expect(await getShareOverview('owner', false)).toEqual({ share: null, candidates: [] });
  });

  it('shows the partner status, and the title only when they share content', async () => {
    store.getShareForUser.mockResolvedValue(accepted);
    store.getFrogsForUsersOnDate.mockResolvedValue(new Map([['owner', { status: 'first_step', title: 'Secreto' }]]));
    const asPartner = await getShareOverview('partner', false);
    expect(asPartner.share).toMatchObject({ role: 'partner', active: true, mySharesContent: false, partner: { id: 'owner' } });
    expect(asPartner.share?.partnerFrog).toEqual({ status: 'first_step', title: 'Secreto' });

    store.getFrogsForUsersOnDate.mockResolvedValue(new Map([['partner', { status: 'done', title: 'Oculto' }]]));
    const asOwner = await getShareOverview('owner', true);
    expect(asOwner.share).toMatchObject({ role: 'owner', mySharesContent: true, partnerFrog: { status: 'done', title: null } });
  });

  it('reports "none" when the partner has no frog today', async () => {
    store.getShareForUser.mockResolvedValue(accepted);
    expect((await getShareOverview('owner', true)).share?.partnerFrog).toEqual({ status: 'none', title: null });
  });

  it('is inactive while pending or when the owner lost Pro', async () => {
    store.getShareForUser.mockResolvedValue(pending);
    expect((await getShareOverview('owner', true)).share).toMatchObject({ active: false, partnerFrog: null });
    store.getShareForUser.mockResolvedValue(accepted);
    mockRequireMinPlan.mockResolvedValue(false);
    expect((await getShareOverview('partner', false)).share).toMatchObject({ active: false, partnerFrog: null });
    expect(mockRequireMinPlan).toHaveBeenCalledWith('owner', 'pro');
  });
});

describe('inviteToShare', () => {
  it('rejects self and non-partners', async () => {
    expect(await inviteToShare('a', 'a')).toBe('not_partner');
    store.areHabitPartners.mockResolvedValue(false);
    expect(await inviteToShare('a', 'b')).toBe('not_partner');
  });

  it('rejects when either side already shares', async () => {
    store.areHabitPartners.mockResolvedValue(true);
    store.getShareForUser.mockResolvedValueOnce(null).mockResolvedValueOnce(pending);
    expect(await inviteToShare('owner', 'partner')).toBe('already_shared');
    store.getShareForUser.mockResolvedValue(null);
    store.createShare.mockResolvedValue('exists');
    expect(await inviteToShare('owner', 'partner')).toBe('already_shared');
  });

  it('creates the share', async () => {
    store.areHabitPartners.mockResolvedValue(true);
    store.getShareForUser.mockResolvedValue(null);
    store.createShare.mockResolvedValue(pending);
    expect(await inviteToShare('owner', 'partner')).toMatchObject({ id: 's1', role: 'owner', status: 'pending' });
  });
});

describe('updateMyShare', () => {
  it('returns not_found without a share', async () => {
    store.getShareForUser.mockResolvedValue(null);
    expect(await updateMyShare('x', { action: 'accept' })).toBe('not_found');
  });

  it('only lets the invited partner accept a pending share', async () => {
    store.getShareForUser.mockResolvedValue(pending);
    expect(await updateMyShare('owner', { action: 'accept' })).toBe('forbidden');
    store.getShareForUser.mockResolvedValue(accepted);
    expect(await updateMyShare('partner', { action: 'accept' })).toBe('forbidden');
  });

  it('accepts and toggles content sharing on the right column', async () => {
    store.getShareForUser.mockResolvedValue(pending);
    store.updateShare.mockResolvedValue(accepted);
    await updateMyShare('partner', { action: 'accept', sharesContent: true });
    expect(store.updateShare).toHaveBeenCalledWith('s1', { status: 'accepted', responded_at: expect.any(String), partner_shares_content: true });

    store.getShareForUser.mockResolvedValue(accepted);
    await updateMyShare('owner', { sharesContent: false });
    expect(store.updateShare).toHaveBeenLastCalledWith('s1', { owner_shares_content: false });

    await updateMyShare('owner', {});
    expect(store.updateShare).toHaveBeenLastCalledWith('s1', {});
  });
});

describe('endMyShare', () => {
  it('deletes the share for either side', async () => {
    store.getShareForUser.mockResolvedValue(null);
    expect(await endMyShare('x')).toBe(false);
    store.getShareForUser.mockResolvedValue(accepted);
    expect(await endMyShare('partner')).toBe(true);
    expect(store.deleteShare).toHaveBeenCalledWith('s1');
  });
});

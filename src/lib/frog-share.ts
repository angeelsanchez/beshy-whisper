import { getTodayDate } from '@/utils/date-helpers';
import { requireMinPlan } from '@/lib/entitlements';
import { toPartnerView, type PartnerFrogView } from '@/lib/frogs';
import {
  areHabitPartners,
  createShare,
  deleteShare,
  getFrogsForUsersOnDate,
  getShareForUser,
  getPartnerSummaries,
  listHabitPartners,
  updateShare,
  type FrogShareRow,
  type PartnerSummary,
} from '@/lib/frogs-store';

/**
 * Sapo compartido (Pro). El dueño (Pro) invita a un partner de hábito; al
 * aceptar, cada uno ve el estado del sapo del otro y solo ve el título si el
 * otro activa «compartir contenido». Si el dueño deja de ser Pro, el vínculo
 * se conserva pero queda inactivo (no se muestra nada) hasta que vuelva.
 */

export type ShareRole = 'owner' | 'partner';

export interface ShareView {
  readonly id: string;
  readonly role: ShareRole;
  readonly status: FrogShareRow['status'];
  readonly active: boolean;
  readonly partner: PartnerSummary;
  readonly mySharesContent: boolean;
  readonly partnerFrog: PartnerFrogView | null;
}

export interface ShareOverview {
  readonly share: ShareView | null;
  readonly candidates: ReadonlyArray<PartnerSummary>;
}

function roleOf(share: FrogShareRow, userId: string): ShareRole {
  return share.owner_id === userId ? 'owner' : 'partner';
}

function otherId(share: FrogShareRow, userId: string): string {
  return roleOf(share, userId) === 'owner' ? share.partner_id : share.owner_id;
}

async function buildShareView(share: FrogShareRow, userId: string): Promise<ShareView> {
  const role = roleOf(share, userId);
  const partnerId = otherId(share, userId);
  const [[partner], ownerIsPro] = await Promise.all([getPartnerSummaries([partnerId]), requireMinPlan(share.owner_id, 'pro')]);
  const active = share.status === 'accepted' && ownerIsPro;
  const partnerSharesContent = role === 'owner' ? share.partner_shares_content : share.owner_shares_content;

  let partnerFrog: PartnerFrogView | null = null;
  if (active) {
    const frogs = await getFrogsForUsersOnDate([partnerId], getTodayDate());
    partnerFrog = toPartnerView(frogs.get(partnerId) ?? null, partnerSharesContent);
  }

  return {
    id: share.id,
    role,
    status: share.status,
    active,
    partner,
    mySharesContent: role === 'owner' ? share.owner_shares_content : share.partner_shares_content,
    partnerFrog,
  };
}

export async function getShareOverview(userId: string, canInvite: boolean): Promise<ShareOverview> {
  const share = await getShareForUser(userId);
  if (share) return { share: await buildShareView(share, userId), candidates: [] };
  return { share: null, candidates: canInvite ? await listHabitPartners(userId) : [] };
}

export type InviteResult = 'not_partner' | 'already_shared' | ShareView;

export async function inviteToShare(ownerId: string, partnerId: string): Promise<InviteResult> {
  if (ownerId === partnerId || !(await areHabitPartners(ownerId, partnerId))) return 'not_partner';
  const [mine, theirs] = await Promise.all([getShareForUser(ownerId), getShareForUser(partnerId)]);
  if (mine || theirs) return 'already_shared';
  const created = await createShare(ownerId, partnerId);
  if (created === 'exists') return 'already_shared';
  return buildShareView(created, ownerId);
}

export interface ShareUpdate {
  readonly action?: 'accept';
  readonly sharesContent?: boolean;
}

export type UpdateShareResult = 'not_found' | 'forbidden' | ShareView;

export async function updateMyShare(userId: string, update: ShareUpdate): Promise<UpdateShareResult> {
  const share = await getShareForUser(userId);
  if (!share) return 'not_found';
  const role = roleOf(share, userId);
  if (update.action === 'accept' && (role !== 'partner' || share.status !== 'pending')) return 'forbidden';

  const patch: Parameters<typeof updateShare>[1] = {
    ...(update.action === 'accept' ? { status: 'accepted' as const, responded_at: new Date().toISOString() } : {}),
    ...(update.sharesContent === undefined
      ? {}
      : role === 'owner'
        ? { owner_shares_content: update.sharesContent }
        : { partner_shares_content: update.sharesContent }),
  };
  return buildShareView(await updateShare(share.id, patch), userId);
}

/** Cualquiera de los dos puede terminar (o rechazar) el sapo compartido. */
export async function endMyShare(userId: string): Promise<boolean> {
  const share = await getShareForUser(userId);
  if (!share) return false;
  await deleteShare(share.id);
  return true;
}

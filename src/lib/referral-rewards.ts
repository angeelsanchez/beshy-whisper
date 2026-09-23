import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { track } from '@/lib/product-events';
import { MAX_REFERRAL_REWARDS_PER_YEAR, nextRewardWindow } from '@/utils/referral-helpers';

const MS_PER_YEAR = 365 * 24 * 60 * 60 * 1000;

export async function hasActiveReferralReward(userId: string, now: Date = new Date()): Promise<boolean> {
  const nowIso = now.toISOString();
  const { data, error } = await supabaseAdmin
    .from('referral_rewards')
    .select('id')
    .eq('user_id', userId)
    .lte('starts_at', nowIso)
    .gt('ends_at', nowIso)
    .limit(1);

  if (error) {
    logger.error('Error checking referral rewards', { userId, detail: error.message });
    return false;
  }
  return Array.isArray(data) && data.length > 0;
}

export type RewardGrantResult = 'granted' | 'capped' | 'error';

/**
 * In-kind reward for the referrer (1 month of Plus per activated friend, max 6
 * per rolling year). No money changes hands, so there is no invoicing or
 * withholding obligation for regular users (plan §7.9).
 */
export async function grantReferralReward(referrerId: string, referralId: string, now: Date = new Date()): Promise<RewardGrantResult> {
  const yearAgoIso = new Date(now.getTime() - MS_PER_YEAR).toISOString();
  const { count, error: countError } = await supabaseAdmin
    .from('referral_rewards')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', referrerId)
    .gte('created_at', yearAgoIso);

  if (countError) {
    logger.error('Error counting referral rewards', { referrerId, detail: countError.message });
    return 'error';
  }

  if ((count ?? 0) >= MAX_REFERRAL_REWARDS_PER_YEAR) {
    await track(referrerId, 'referral_reward_capped', { referralId });
    return 'capped';
  }

  const { data: latest, error: latestError } = await supabaseAdmin
    .from('referral_rewards')
    .select('ends_at')
    .eq('user_id', referrerId)
    .order('ends_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) {
    logger.error('Error fetching latest referral reward', { referrerId, detail: latestError.message });
    return 'error';
  }

  const window = nextRewardWindow(latest?.ends_at ? new Date(String(latest.ends_at)) : null, now);
  const { error: insertError } = await supabaseAdmin.from('referral_rewards').insert({
    user_id: referrerId,
    referral_id: referralId,
    starts_at: window.startsAt.toISOString(),
    ends_at: window.endsAt.toISOString(),
  });

  if (insertError) {
    logger.error('Error inserting referral reward', { referrerId, detail: insertError.message });
    return 'error';
  }

  await track(referrerId, 'referral_reward_granted', { referralId, endsAt: window.endsAt.toISOString() });
  return 'granted';
}

'use client';

import { useCallback, useEffect, useState } from 'react';

export interface AffiliateCommissionSummary {
  readonly period: string;
  readonly commissionCents: number;
  readonly clawbackCents: number;
}

export interface AffiliateDashboardData {
  readonly name: string;
  readonly commissionPct: number;
  readonly codes: readonly string[];
  readonly clicks: number;
  readonly activations: number;
  readonly conversions: number;
  readonly commissions: readonly AffiliateCommissionSummary[];
}

export interface ReferralDashboardData {
  readonly inviteCode: string | null;
  readonly inviteUrl: string | null;
  readonly invitedActivated: number;
  readonly rewardsThisYear: number;
  readonly rewardsCap: number;
  readonly rewardActiveUntil: string | null;
  readonly affiliate: AffiliateDashboardData | null;
}

interface State {
  readonly data: ReferralDashboardData | null;
  readonly loading: boolean;
  readonly creating: boolean;
  readonly error: string | null;
}

export interface UseReferralDashboardResult extends State {
  readonly createInviteLink: () => Promise<void>;
}

export function useReferralDashboard(): UseReferralDashboardResult {
  const [state, setState] = useState<State>({ data: null, loading: true, creating: false, error: null });

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/referrals/me', { signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error('load');
        const data = (await res.json()) as ReferralDashboardData;
        setState(prev => ({ ...prev, data, loading: false }));
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setState(prev => ({ ...prev, loading: false, error: 'No se pudo cargar tu información de invitaciones' }));
      });
    return () => controller.abort();
  }, []);

  const createInviteLink = useCallback(async (): Promise<void> => {
    setState(prev => ({ ...prev, creating: true, error: null }));
    try {
      const res = await fetch('/api/referrals/me', { method: 'POST' });
      if (!res.ok) throw new Error('create');
      const created = (await res.json()) as { inviteCode: string; inviteUrl: string };
      setState(prev => ({
        ...prev,
        creating: false,
        data: prev.data ? { ...prev.data, inviteCode: created.inviteCode, inviteUrl: created.inviteUrl } : prev.data,
      }));
    } catch {
      setState(prev => ({ ...prev, creating: false, error: 'No se pudo crear tu enlace' }));
    }
  }, []);

  return { ...state, createInviteLink };
}

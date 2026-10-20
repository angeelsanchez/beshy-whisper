import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/lib/logger';
import { getTodayDate } from '@/utils/date-helpers';
import { PRO_MAX_ACTIVE_INITIATIVES, PRO_MAX_PARTICIPANTS } from '@/app/api/initiatives/initiative-limits';

interface ManageableInitiative {
  readonly id: string;
  readonly creator_id: string;
  readonly is_active: boolean;
}

interface LoadManageableParams {
  readonly initiativeId: string;
  readonly userId: string;
  readonly isAdmin: boolean;
}

type ManageResult =
  | { readonly ok: true; readonly initiative: ManageableInitiative }
  | { readonly ok: false; readonly response: NextResponse };

function fail(error: string, status: number): { ok: false; response: NextResponse } {
  return { ok: false, response: NextResponse.json({ error }, { status }) };
}

/** Admins manage any initiative; everyone else only the active ones they created. */
export async function loadManageableInitiative(params: LoadManageableParams): Promise<ManageResult> {
  const { initiativeId, userId, isAdmin } = params;

  const { data, error } = await supabaseAdmin
    .from('initiatives')
    .select('id, creator_id, is_active')
    .eq('id', initiativeId)
    .maybeSingle();

  if (error) {
    logger.error('Error loading initiative for management', { detail: error.message });
    return fail('Internal server error', 500);
  }

  if (!data || (!isAdmin && !data.is_active)) {
    return fail('Initiative not found', 404);
  }

  if (!isAdmin && data.creator_id !== userId) {
    return fail('Forbidden', 403);
  }

  return { ok: true, initiative: data as ManageableInitiative };
}

export function isOverParticipantsCap(maxParticipants: number | null | undefined): boolean {
  return maxParticipants === null || (maxParticipants !== undefined && maxParticipants > PRO_MAX_PARTICIPANTS);
}

export function participantsCapResponse(): NextResponse {
  return NextResponse.json(
    {
      error: 'Invalid request data',
      details: {
        formErrors: [],
        fieldErrors: { maxParticipants: [`El máximo de participantes es ${PRO_MAX_PARTICIPANTS}`] },
      },
    },
    { status: 400 }
  );
}

export async function hasReachedActiveInitiativesLimit(userId: string): Promise<boolean | null> {
  const { count, error } = await supabaseAdmin
    .from('initiatives')
    .select('id', { count: 'exact', head: true })
    .eq('creator_id', userId)
    .eq('is_active', true)
    .or(`end_date.is.null,end_date.gte.${getTodayDate()}`);

  if (error) {
    logger.error('Error counting active initiatives', { detail: error.message });
    return null;
  }

  return (count ?? 0) >= PRO_MAX_ACTIVE_INITIATIVES;
}

export function activeInitiativesLimitResponse(): NextResponse {
  return NextResponse.json(
    {
      error: `Puedes tener como máximo ${PRO_MAX_ACTIVE_INITIATIVES} iniciativas activas. Termina una para crear otra.`,
      limitReached: true,
    },
    { status: 403 }
  );
}

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { BASE_URL } from '@/lib/constants';
import { ensureUserReferralCode, getAffiliateDashboard, getUserReferralSummary } from '@/lib/affiliate-reports';

function inviteUrl(code: string | null): string | null {
  return code ? `${BASE_URL}/?ref=${encodeURIComponent(code)}` : null;
}

export async function GET(_request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const [summary, affiliate] = await Promise.all([
    getUserReferralSummary(session.user.id),
    getAffiliateDashboard(session.user.id),
  ]);

  return NextResponse.json({ ...summary, inviteUrl: inviteUrl(summary.inviteCode), affiliate });
}

export async function POST(_request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const code = await ensureUserReferralCode(session.user.id);
  if (!code) {
    return NextResponse.json({ error: 'No se pudo crear tu enlace' }, { status: 500 });
  }
  return NextResponse.json({ inviteCode: code, inviteUrl: inviteUrl(code) });
}

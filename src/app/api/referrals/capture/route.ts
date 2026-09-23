import { NextRequest, NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { track } from '@/lib/product-events';
import { captureReferralSchema } from '@/lib/schemas/referrals';
import { isReferralCodeUsable } from '@/lib/referrals';
import { REFERRAL_COOKIE_MAX_AGE_SECONDS, REFERRAL_COOKIE_NAME, signReferralCookie } from '@/lib/referral-cookie';
import { normalizeReferralCode } from '@/utils/referral-helpers';

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const parsed = captureReferralSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const code = normalizeReferralCode(parsed.data.code);
  if (!code || !(await isReferralCodeUsable(code))) {
    return NextResponse.json({ error: 'Código no válido' }, { status: 404 });
  }

  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) {
    logger.error('NEXTAUTH_SECRET missing, cannot sign referral cookie');
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(REFERRAL_COOKIE_NAME, await signReferralCookie(code, secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: REFERRAL_COOKIE_MAX_AGE_SECONDS,
  });

  await track(null, 'referral_click', { code });
  return response;
}

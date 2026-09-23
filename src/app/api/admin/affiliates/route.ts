import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { affiliateReportQuerySchema, createAffiliateSchema } from '@/lib/schemas/referrals';
import { createAffiliate, listAffiliatesForAdmin } from '@/lib/affiliate-reports';
import { periodKey } from '@/utils/referral-helpers';

async function requireAdmin(): Promise<NextResponse | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Solo administradores' }, { status: 403 });
  }
  return null;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const denied = await requireAdmin();
  if (denied) return denied;

  const parsed = affiliateReportQuerySchema.safeParse({
    period: request.nextUrl.searchParams.get('period') ?? periodKey(new Date()),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const affiliates = await listAffiliatesForAdmin(parsed.data.period);
  if (!affiliates) {
    return NextResponse.json({ error: 'Error al obtener afiliados' }, { status: 500 });
  }
  return NextResponse.json({ period: parsed.data.period, affiliates });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const denied = await requireAdmin();
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const parsed = createAffiliateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const result = await createAffiliate(parsed.data);
  if (result === 'code_taken') {
    return NextResponse.json({ error: 'Ese código ya existe' }, { status: 409 });
  }
  if (result === 'error') {
    return NextResponse.json({ error: 'No se pudo crear el afiliado' }, { status: 500 });
  }
  return NextResponse.json(result, { status: 201 });
}

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { affiliateReportQuerySchema } from '@/lib/schemas/referrals';
import { getCommissionReportRows } from '@/lib/affiliate-reports';
import { buildCommissionCsv } from '@/utils/referral-helpers';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Solo administradores' }, { status: 403 });
  }

  const parsed = affiliateReportQuerySchema.safeParse({ period: request.nextUrl.searchParams.get('period') });
  if (!parsed.success) {
    return NextResponse.json({ error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const rows = await getCommissionReportRows(parsed.data.period);
  if (!rows) {
    return NextResponse.json({ error: 'Error al generar el informe' }, { status: 500 });
  }

  return new NextResponse(buildCommissionCsv(rows), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="comisiones-afiliados-${parsed.data.period}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}

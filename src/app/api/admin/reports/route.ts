import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { adminReportsQuerySchema, updateReportSchema } from '@/lib/schemas/user-safety';
import { listReports, updateReport, SAFETY_ERRORS } from '@/lib/user-safety';

async function requireAdmin(): Promise<{ readonly adminId: string } | NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Solo administradores' }, { status: 403 });
  }
  return { adminId: session.user.id };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const parsed = adminReportsQuerySchema.safeParse({
    status: request.nextUrl.searchParams.get('status') ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const result = await listReports(parsed.data.status);
  if (!result.ok) {
    const { status, message } = SAFETY_ERRORS[result.code];
    return NextResponse.json({ error: message }, { status });
  }
  return NextResponse.json({ reports: result.data });
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const parsed = updateReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const result = await updateReport({ adminId: auth.adminId, ...parsed.data });
  if (!result.ok) {
    const { status, message } = SAFETY_ERRORS[result.code];
    return NextResponse.json({ error: message }, { status });
  }
  return NextResponse.json({ ok: true });
}

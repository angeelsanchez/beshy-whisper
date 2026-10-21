import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { adminSupportQuerySchema, updateSupportMessageSchema } from '@/lib/schemas/support';
import { listSupportMessages, updateSupportMessage, SUPPORT_ERRORS } from '@/lib/support';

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

  const parsed = adminSupportQuerySchema.safeParse({
    status: request.nextUrl.searchParams.get('status') ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const result = await listSupportMessages(parsed.data.status);
  if (!result.ok) {
    const { status, message } = SUPPORT_ERRORS[result.code];
    return NextResponse.json({ error: message }, { status });
  }
  return NextResponse.json({ messages: result.data });
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const denied = await requireAdmin();
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const parsed = updateSupportMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const result = await updateSupportMessage(parsed.data);
  if (!result.ok) {
    const { status, message } = SUPPORT_ERRORS[result.code];
    return NextResponse.json({ error: message }, { status });
  }
  return NextResponse.json({ ok: true });
}

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { getClientIp } from '@/lib/client-ip';
import { supportMessageSchema } from '@/lib/schemas/support';
import { submitSupportMessage, SUPPORT_ERRORS } from '@/lib/support';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const parsed = supportMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const result = await submitSupportMessage({
    userId: session?.user?.id ?? null,
    email: parsed.data.email,
    category: parsed.data.category,
    message: parsed.data.message,
    token: parsed.data.token,
    ip: getClientIp(request.headers),
  });
  if (!result.ok) {
    const { status, message } = SUPPORT_ERRORS[result.code];
    return NextResponse.json({ error: message }, { status });
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}

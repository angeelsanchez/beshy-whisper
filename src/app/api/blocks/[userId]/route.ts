import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { userIdParamSchema } from '@/lib/schemas/user-safety';
import { unblockUser, SAFETY_ERRORS } from '@/lib/user-safety';

interface RouteParams {
  readonly params: Promise<{ userId: string }>;
}

export async function DELETE(_request: NextRequest, { params }: RouteParams): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const parsed = userIdParamSchema.safeParse((await params).userId);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().formErrors },
      { status: 400 },
    );
  }

  const result = await unblockUser(session.user.id, parsed.data);
  if (!result.ok) {
    const { status, message } = SAFETY_ERRORS[result.code];
    return NextResponse.json({ error: message }, { status });
  }

  return NextResponse.json({ blocked: false });
}

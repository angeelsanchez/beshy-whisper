import { NextRequest, NextResponse } from 'next/server';
import { townUserIdSchema } from '@/lib/town';
import { deleteOwnerNote } from '@/lib/town-store';
import { getSessionUserId, invalid, notFound, serverError, unauthorized } from '@/app/api/town/town-route-helpers';

interface RouteContext {
  readonly params: Promise<{ readonly noteId: string }>;
}

export async function DELETE(_request: NextRequest, { params }: RouteContext): Promise<NextResponse> {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const parsed = townUserIdSchema.safeParse((await params).noteId);
  if (!parsed.success) return invalid(parsed.error);

  try {
    const result = await deleteOwnerNote(userId, parsed.data);
    if (result === 'not_found') return notFound();
    if (result === 'forbidden') return NextResponse.json({ error: 'No tienes permiso' }, { status: 403 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError('town note DELETE', error);
  }
}

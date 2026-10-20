import { NextRequest, NextResponse } from 'next/server';
import { getTodayDate } from '@/utils/date-helpers';
import { townUserIdSchema, visitNoteSchema } from '@/lib/town';
import { checkVisitAccess, createVisitNote } from '@/lib/town-store';
import { getSessionUserId, invalid, readJson, serverError, unauthorized, visitDenied } from '@/app/api/town/town-route-helpers';

interface RouteContext {
  readonly params: Promise<{ readonly userId: string }>;
}

/** Deja una nota (≤140) en el buzón de un amigo. Una por pueblo y día. */
export async function POST(request: NextRequest, { params }: RouteContext): Promise<NextResponse> {
  const authorId = await getSessionUserId();
  if (!authorId) return unauthorized();

  const ownerParsed = townUserIdSchema.safeParse((await params).userId);
  if (!ownerParsed.success) return invalid(ownerParsed.error);
  const parsed = visitNoteSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalid(parsed.error);

  try {
    const access = await checkVisitAccess(authorId, ownerParsed.data);
    if (!access.ok) return visitDenied(access.reason);
    const created = await createVisitNote({ ownerId: ownerParsed.data, authorId, body: parsed.data.body, date: getTodayDate() });
    if (created === 'exists') {
      return NextResponse.json({ error: 'Ya has dejado una nota hoy en este pueblo' }, { status: 409 });
    }
    return NextResponse.json({ note: created }, { status: 201 });
  } catch (error) {
    return serverError('town note POST', error);
  }
}

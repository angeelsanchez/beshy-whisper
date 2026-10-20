import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { z } from 'zod';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { logger } from '@/lib/logger';
import { track } from '@/lib/product-events';
import {
  buildUserDataExport,
  claimExportSlot,
  exportFileName,
  releaseExportSlot,
} from '@/lib/data-export';

const exportQuerySchema = z.object({
  format: z.enum(['json']).default('json'),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const parsed = exportQuerySchema.safeParse({
    format: request.nextUrl.searchParams.get('format') ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const userId = session.user.id;
  const slot = claimExportSlot(userId);
  if (!slot.allowed) {
    return NextResponse.json(
      { error: 'Ya has descargado tus datos hace un momento. Inténtalo en un minuto.' },
      { status: 429, headers: { 'Retry-After': String(slot.retryAfterSeconds) } }
    );
  }

  try {
    const now = new Date();
    const payload = await buildUserDataExport(userId, now);
    logger.info('User data exported', { userId, unavailable: payload.unavailableSections.length });
    await track(userId, 'data_exported', { format: parsed.data.format });
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${exportFileName(now)}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    releaseExportSlot(userId);
    logger.error('Error building user data export', {
      userId,
      detail: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ error: 'No se pudieron preparar tus datos. Inténtalo de nuevo.' }, { status: 500 });
  }
}

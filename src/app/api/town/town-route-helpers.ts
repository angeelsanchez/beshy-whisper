import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import type { ZodError } from 'zod';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { logger } from '@/lib/logger';
import type { VisitDenial } from '@/lib/town-store';

export async function getSessionUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.id ?? null;
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
}

export function notFound(): NextResponse {
  return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
}

export function invalid(error?: ZodError): NextResponse {
  return NextResponse.json(
    { error: 'Datos inválidos', details: error ? error.flatten().fieldErrors : undefined },
    { status: 400 },
  );
}

export function serverError(context: string, error: unknown): NextResponse {
  logger.error(`Error in ${context}`, { detail: error instanceof Error ? error.message : String(error) });
  return NextResponse.json({ error: 'Error interno' }, { status: 500 });
}

export async function readJson(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

const VISIT_DENIALS: Readonly<Record<VisitDenial, { readonly status: number; readonly error: string }>> = {
  self: { status: 400, error: 'Este es tu pueblo' },
  // Un bloqueo se responde igual que un usuario inexistente: no revela la relación.
  not_found: { status: 404, error: 'No encontrado' },
  not_mutual: { status: 403, error: 'Solo puedes visitar pueblos de amigos que también te siguen' },
  closed: { status: 403, error: 'Este pueblo no admite visitas ahora' },
};

export function visitDenied(reason: VisitDenial): NextResponse {
  const { status, error } = VISIT_DENIALS[reason];
  return NextResponse.json({ error }, { status });
}

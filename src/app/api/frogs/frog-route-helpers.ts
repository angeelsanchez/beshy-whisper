import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import type { ZodError } from 'zod';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { logger } from '@/lib/logger';
import { requireMinPlan } from '@/lib/entitlements';
import { track } from '@/lib/product-events';
import { FROG_FEATURE_MIN_PLAN, FROG_UPGRADE_MESSAGES, type FrogFeature } from '@/lib/frogs';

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

export function invalid(error: ZodError): NextResponse {
  return NextResponse.json({ error: 'Datos inválidos', details: error.flatten().fieldErrors }, { status: 400 });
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

/** null = permitido; si no, la respuesta 403 de paywall ya registrada. */
export async function gateFeature(userId: string, feature: FrogFeature): Promise<NextResponse | null> {
  if (await requireMinPlan(userId, FROG_FEATURE_MIN_PLAN[feature])) return null;
  await track(userId, 'paywall_viewed', { feature: `frogs_${feature}` });
  return NextResponse.json({ error: FROG_UPGRADE_MESSAGES[feature], upgradeRequired: true }, { status: 403 });
}

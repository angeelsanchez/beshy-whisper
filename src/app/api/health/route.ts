import { NextRequest, NextResponse } from 'next/server';
import { getRedisClient, isRedisAvailable } from '@/lib/redis';
import { safeCompare } from '@/utils/crypto-helpers';

export const dynamic = 'force-dynamic';

interface RedisHealth {
  available: boolean;
  latency: number | null;
}

function hasInternalApiKey(request: NextRequest): boolean {
  const internalKey = process.env.INTERNAL_API_KEY;
  const authHeader = request.headers.get('authorization');
  if (!internalKey || !authHeader) return false;
  return safeCompare(authHeader, `Bearer ${internalKey}`);
}

async function checkRedis(): Promise<RedisHealth> {
  if (!isRedisAvailable()) return { available: false, latency: null };
  try {
    const start = Date.now();
    await getRedisClient().ping();
    return { available: true, latency: Date.now() - start };
  } catch {
    return { available: false, latency: null };
  }
}

/**
 * Público: solo `{ status: 'ok' }` (monitores, healthcheck del contenedor).
 * Con `Authorization: Bearer <INTERNAL_API_KEY>` añade uptime, memoria y
 * Redis; sin la clave configurada nunca se exponen.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  if (!hasInternalApiKey(request)) {
    return NextResponse.json({ status: 'ok' });
  }

  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    redis: await checkRedis(),
  });
}

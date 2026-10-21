import { NextRequest, NextResponse } from 'next/server';
import { getClientIp } from '@/lib/client-ip';

// In-memory rate limiting (works in Edge Runtime, persists per container instance)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

const ONE_MINUTE_MS = 60_000;
const MAX_TRACKED_KEYS = 10_000;

/**
 * Límites por IP real del cliente (ver `getClientIp`: X-Real-IP de nginx o la
 * última entrada de X-Forwarded-For). Primer prefijo que coincide gana, así
 * que los más específicos van antes. Ventana de 1 minuto en todos.
 *
 * | Prefijo                     | req/min | Motivo                                   |
 * |-----------------------------|---------|------------------------------------------|
 * | /api/auth/check-lockout     | 5       | Fuerza bruta de login                    |
 * | /api/auth/register          | 5       | Altas masivas                            |
 * | /api/auth/callback          | 5       | Login (credentials/OAuth)                |
 * | /api/generate-image         | 5       | Lanza Chromium (CPU/RAM)                 |
 * | /api/generate-pdf           | 5       | Lanza Chromium (CPU/RAM)                 |
 * | /api/billing                | 10      | Crea sesiones de Checkout/Portal         |
 * | /api/reports                | 10      | Denuncias de contenido                   |
 * | /api/user/account           | 5       | Borrado de cuenta (verifica contraseña)  |
 * | /api/support                | 5       | Formulario de ayuda y contacto           |
 * | /api/user/export            | 2       | Export completo de datos (pesado)        |
 * | /api/webhooks               | 10      | Webhooks propios (no Stripe)             |
 * | /api/user/update-photo      | 10      | Subida a Storage                         |
 * | /api/user/delete-photo      | 10      | Storage                                  |
 * | /api/user/update-bio        | 15      |                                          |
 * | /api/posts, /api/follows    | 20      |                                          |
 * | /api/users/search           | 20      |                                          |
 * | /api/likes, /api/feed       | 30      | también notifications, habits, initiatives |
 * | /api/focus                  | 30      | Sesiones de foco                         |
 * | /api/frogs, /api/town       | 60      | Sapos y pueblo (explícito, = default)    |
 * | resto de /api/*             | 60      | DEFAULT_LIMIT                            |
 *
 * Sin límite: /api/internal/*, /api/health y /api/webhooks/stripe (Stripe
 * manda ráfagas de 6-8 eventos por checkout; la firma `constructEvent` es la
 * autenticación y un 429 retrasaría desbloqueos de plan).
 */
const RATE_LIMITS: Record<string, { max: number; windowMs: number }> = {
  '/api/auth/check-lockout': { max: 5, windowMs: ONE_MINUTE_MS },
  '/api/auth/register': { max: 5, windowMs: ONE_MINUTE_MS },
  '/api/auth/callback': { max: 5, windowMs: ONE_MINUTE_MS },
  '/api/generate-image': { max: 5, windowMs: ONE_MINUTE_MS },
  '/api/generate-pdf': { max: 5, windowMs: ONE_MINUTE_MS },
  '/api/billing/confirm': { max: 30, windowMs: ONE_MINUTE_MS },
  '/api/user/entries': { max: 120, windowMs: ONE_MINUTE_MS },
  '/api/billing': { max: 10, windowMs: ONE_MINUTE_MS },
  '/api/user/account': { max: 5, windowMs: ONE_MINUTE_MS },
  '/api/user/export': { max: 2, windowMs: ONE_MINUTE_MS },
  '/api/reports': { max: 10, windowMs: ONE_MINUTE_MS },
  '/api/support': { max: 5, windowMs: ONE_MINUTE_MS },
  '/api/focus': { max: 30, windowMs: ONE_MINUTE_MS },
  '/api/frogs': { max: 60, windowMs: ONE_MINUTE_MS },
  '/api/town': { max: 60, windowMs: ONE_MINUTE_MS },
  '/api/likes': { max: 30, windowMs: ONE_MINUTE_MS },
  '/api/posts': { max: 20, windowMs: ONE_MINUTE_MS },
  '/api/notifications': { max: 30, windowMs: ONE_MINUTE_MS },
  '/api/webhooks': { max: 10, windowMs: ONE_MINUTE_MS },
  '/api/follows': { max: 20, windowMs: ONE_MINUTE_MS },
  '/api/feed': { max: 30, windowMs: ONE_MINUTE_MS },
  '/api/habits': { max: 30, windowMs: ONE_MINUTE_MS },
  '/api/user/update-photo': { max: 10, windowMs: ONE_MINUTE_MS },
  '/api/user/delete-photo': { max: 10, windowMs: ONE_MINUTE_MS },
  '/api/user/update-bio': { max: 15, windowMs: ONE_MINUTE_MS },
  '/api/users/search': { max: 20, windowMs: ONE_MINUTE_MS },
  '/api/initiatives': { max: 30, windowMs: ONE_MINUTE_MS },
};

const DEFAULT_LIMIT = { max: 60, windowMs: ONE_MINUTE_MS };

const EXEMPT_PREFIXES: readonly string[] = ['/api/internal/', '/api/health'];
const EXEMPT_EXACT_ROUTES: readonly string[] = ['/api/webhooks/stripe'];

function isRateLimitExempt(pathname: string): boolean {
  if (EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return true;
  return EXEMPT_EXACT_ROUTES.some((route) => pathname === route || pathname === `${route}/`);
}

function getRateLimit(pathname: string) {
  for (const [prefix, limit] of Object.entries(RATE_LIMITS)) {
    if (pathname.startsWith(prefix)) return limit;
  }
  return DEFAULT_LIMIT;
}

function cleanupExpiredEntries() {
  const now = Date.now();
  for (const [key, value] of rateLimitMap) {
    if (now > value.resetTime) {
      rateLimitMap.delete(key);
    }
  }
}

function checkRateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();

  if (rateLimitMap.size > MAX_TRACKED_KEYS) {
    cleanupExpiredEntries();
  }

  const record = rateLimitMap.get(key);

  if (!record || now > record.resetTime) {
    rateLimitMap.set(key, { count: 1, resetTime: now + windowMs });
    return { allowed: true, remaining: max - 1, resetIn: Math.ceil(windowMs / 1000) };
  }

  if (record.count >= max) {
    return {
      allowed: false,
      remaining: 0,
      resetIn: Math.ceil((record.resetTime - now) / 1000),
    };
  }

  record.count++;
  return {
    allowed: true,
    remaining: max - record.count,
    resetIn: Math.ceil((record.resetTime - now) / 1000),
  };
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!pathname.startsWith('/api/')) {
    return NextResponse.next();
  }

  if (isRateLimitExempt(pathname)) {
    return NextResponse.next();
  }

  const ip = getClientIp(request.headers);
  const { max, windowMs } = getRateLimit(pathname);
  const key = `${ip}:${pathname.split('/').slice(0, 4).join('/')}`;

  const result = checkRateLimit(key, max, windowMs);

  if (!result.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      {
        status: 429,
        headers: {
          'Retry-After': String(result.resetIn),
          'X-RateLimit-Limit': String(max),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(result.resetIn),
        },
      }
    );
  }

  const response = NextResponse.next();
  response.headers.set('X-RateLimit-Limit', String(max));
  response.headers.set('X-RateLimit-Remaining', String(result.remaining));
  response.headers.set('X-RateLimit-Reset', String(result.resetIn));

  return response;
}

export const config = {
  matcher: '/api/:path*',
};

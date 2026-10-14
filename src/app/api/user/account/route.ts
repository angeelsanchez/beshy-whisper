import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/auth';
import { logger } from '@/lib/logger';
import { checkLockout, recordLoginAttempt } from '@/lib/auth-lockout';
import { getClientIp } from '@/lib/client-ip';
import {
  AccountDeletionError,
  deleteAccountSchema,
  deleteUserAccount,
  getDeletableAccount,
  verifyAccountPassword,
  type DeletableAccount,
} from '@/lib/account-deletion';

const STATUS_NO_CONTENT = 204;

async function readJson(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** Devuelve una respuesta de error si la contraseña no supera la verificación. */
async function rejectInvalidPassword(
  request: NextRequest,
  account: DeletableAccount,
  password: string | undefined
): Promise<NextResponse | null> {
  if (!account.passwordHash) return null;

  if (!password) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: { password: ['Introduce tu contraseña'] } },
      { status: 400 }
    );
  }

  const ip = getClientIp(request.headers);
  const lockout = await checkLockout(ip, account.email);
  if (lockout.locked) {
    return NextResponse.json({ error: 'Demasiados intentos. Inténtalo más tarde.' }, { status: 429 });
  }

  if (!(await verifyAccountPassword(password, account.passwordHash))) {
    await recordLoginAttempt(ip, account.email, false);
    return NextResponse.json({ error: 'Contraseña incorrecta' }, { status: 403 });
  }
  return null;
}

function deletionErrorResponse(error: unknown): NextResponse {
  if (error instanceof AccountDeletionError && error.code === 'stripe_unconfigured') {
    return NextResponse.json(
      { error: 'No podemos cancelar tu suscripción ahora mismo. Inténtalo más tarde.' },
      { status: 503 }
    );
  }
  if (!(error instanceof AccountDeletionError)) {
    logger.error('Unexpected account deletion error', { detail: error instanceof Error ? error.message : String(error) });
  }
  return NextResponse.json({ error: 'No se pudo eliminar la cuenta' }, { status: 500 });
}

export async function GET(): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const account = await getDeletableAccount(session.user.id);
    return NextResponse.json({ requiresPassword: Boolean(account?.passwordHash) });
  } catch {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  const userId = session.user.id;

  const parsed = deleteAccountSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Datos inválidos', details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  try {
    const account = await getDeletableAccount(userId);
    if (!account) return new NextResponse(null, { status: STATUS_NO_CONTENT });

    const rejection = await rejectInvalidPassword(request, account, parsed.data.password);
    if (rejection) return rejection;

    await deleteUserAccount(userId);
    return new NextResponse(null, { status: STATUS_NO_CONTENT });
  } catch (error) {
    return deletionErrorResponse(error);
  }
}

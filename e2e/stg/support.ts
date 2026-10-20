import { test as base, expect, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as crypto from 'node:crypto';

export const TEST_PASSWORD = 'E2eTestPass1!';
const COOKIE_CONSENT_KEY = 'beshy-cookie-consent';
const DELETE_CONFIRMATION = 'ELIMINAR';

/** El middleware limita a 5 req/min por IP en register, login y borrado de cuenta. */
const AUTH_MIN_GAP_MS = 13_000;
const PACE_FILE = path.join(os.tmpdir(), 'beshy-e2e-stg-auth-pace.json');
const HTTP_TOO_MANY = 429;
const REGISTER_RETRY_WAIT_MS = 20_000;
const REGISTER_MAX_ATTEMPTS = 3;
const REDIRECT_TIMEOUT_MS = 20_000;
const SETTLE_TIMEOUT_MS = 5_000;

const RECAPTCHA_MOCK = `
  window.grecaptcha = {
    ready: function (cb) { if (cb) cb(); },
    execute: function () { return Promise.resolve('mock-recaptcha-token'); },
    render: function () { return 0; },
    getResponse: function () { return 'mock-recaptcha-token'; },
    reset: function () {},
  };
`;

type PaceKind = 'login' | 'register' | 'delete';

export interface Account {
  readonly email: string;
  readonly password: string;
  readonly name: string;
  readonly bsyId: string;
}

export interface Session {
  readonly account: Account;
  readonly context: BrowserContext;
  readonly page: Page;
}

type PaceState = Partial<Record<PaceKind, number>>;

function readPaceState(): PaceState {
  try {
    return JSON.parse(fs.readFileSync(PACE_FILE, 'utf8')) as PaceState;
  } catch {
    return {};
  }
}

function writePaceState(state: PaceState): void {
  try {
    fs.writeFileSync(PACE_FILE, JSON.stringify(state));
  } catch {
    // sin fichero de pacing solo perdemos el espaciado; los reintentos de 429 cubren el resto
  }
}

/** Espera a que la hidratación termine sin depender de que la red llegue a quedar en silencio (hay canales realtime abiertos). */
export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('load');
  await page.waitForLoadState('networkidle', { timeout: SETTLE_TIMEOUT_MS }).catch(() => undefined);
}

export async function paceAuth(kind: PaceKind): Promise<void> {
  const last = readPaceState()[kind] ?? 0;
  const wait = last + AUTH_MIN_GAP_MS - Date.now();
  if (wait > 0) await new Promise<void>((resolve) => setTimeout(resolve, wait));
  writePaceState({ ...readPaceState(), [kind]: Date.now() });
}

export function randomSuffix(): string {
  return crypto.randomBytes(4).toString('hex');
}

export function uniqueEmail(role: string): string {
  return `qa-${role}-${Date.now().toString(36)}${randomSuffix()}@beshy.test`;
}

/** reCAPTCHA falso + banner de cookies descartado: no aportan nada al flujo bajo prueba. */
export async function prepareContext(context: BrowserContext): Promise<void> {
  await context.addInitScript((key: string) => {
    try {
      globalThis.localStorage.setItem(key, 'rejected');
    } catch {
      // origen sin localStorage (p. ej. about:blank)
    }
  }, COOKIE_CONSENT_KEY);
  await context.route('**/recaptcha/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('.js') || url.includes('.js?')) {
      return route.fulfill({ status: 200, contentType: 'text/javascript', body: RECAPTCHA_MOCK });
    }
    return route.fulfill({ status: 200, body: '' });
  });
}

export async function registerAccount(context: BrowserContext, role: string): Promise<Account> {
  const email = uniqueEmail(role);
  const name = `QA ${role} ${randomSuffix()}`;
  for (let attempt = 1; attempt <= REGISTER_MAX_ATTEMPTS; attempt++) {
    await paceAuth('register');
    const res = await context.request.post('/api/auth/register', {
      data: { email, password: TEST_PASSWORD, token: 'e2e-bypass', name },
    });
    if (res.status() === HTTP_TOO_MANY && attempt < REGISTER_MAX_ATTEMPTS) {
      await new Promise<void>((resolve) => setTimeout(resolve, REGISTER_RETRY_WAIT_MS));
      continue;
    }
    expect(res.status(), `register ${role}: ${await res.text()}`).toBe(200);
    const body = (await res.json()) as { bsy_id: string };
    return { email, password: TEST_PASSWORD, name, bsyId: body.bsy_id };
  }
  throw new Error('unreachable');
}

export async function loginWithUi(page: Page, account: Pick<Account, 'email' | 'password'>): Promise<void> {
  await paceAuth('login');
  await page.goto('/login');
  await settle(page);
  await page.waitForFunction(() => 'grecaptcha' in globalThis);
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: REDIRECT_TIMEOUT_MS });
  await settle(page);
}

interface ContextOptions {
  readonly baseURL: string | undefined;
  readonly viewport: { width: number; height: number } | null;
  readonly userAgent: string | undefined;
  readonly isMobile: boolean | undefined;
  readonly hasTouch: boolean | undefined;
  readonly deviceScaleFactor: number | undefined;
}

export async function openSession(browser: Browser, role: string, options: ContextOptions): Promise<Session> {
  const context = await browser.newContext({
    baseURL: options.baseURL,
    locale: 'es-ES',
    viewport: options.viewport ?? undefined,
    userAgent: options.userAgent,
    isMobile: options.isMobile,
    hasTouch: options.hasTouch,
    deviceScaleFactor: options.deviceScaleFactor,
  });
  await prepareContext(context);
  const account = await registerAccount(context, role);
  const page = await context.newPage();
  await loginWithUi(page, account);
  return { account, context, page };
}

async function deleteAccountBestEffort(session: Session): Promise<void> {
  try {
    await paceAuth('delete');
    await session.context.request.delete('/api/user/account', {
      data: { confirmation: DELETE_CONFIRMATION, password: session.account.password },
      timeout: 30_000,
    });
  } catch {
    // limpieza de cortesía: una cuenta qa-*@beshy.test sobrante no invalida el resultado
  }
}

/** Las sesiones se abren con `browser.newContext`, así que Playwright no las fotografía solo. */
async function attachSessionEvidence(session: Session, testInfo: TestInfo, index: number): Promise<void> {
  try {
    const label = `session-${index}-${session.account.bsyId}`;
    await testInfo.attach(`${label}.png`, { body: await session.page.screenshot(), contentType: 'image/png' });
    await testInfo.attach(`${label}.aria.txt`, {
      body: await session.page.locator('body').ariaSnapshot({ timeout: 5_000 }),
      contentType: 'text/plain',
    });
  } catch {
    // la página puede haberse cerrado ya; la evidencia es opcional
  }
}

interface StgFixtures {
  readonly startSession: (role: string) => Promise<Session>;
}

export const test = base.extend<StgFixtures>({
  context: async ({ context }, provide) => {
    await prepareContext(context);
    await provide(context);
  },
  startSession: async ({ browser }, provide, testInfo) => {
    const sessions: Session[] = [];
    const projectUse = testInfo.project.use;
    const options: ContextOptions = {
      baseURL: projectUse.baseURL,
      viewport: projectUse.viewport ?? null,
      userAgent: projectUse.userAgent,
      isMobile: projectUse.isMobile,
      hasTouch: projectUse.hasTouch,
      deviceScaleFactor: projectUse.deviceScaleFactor,
    };
    await provide(async (role: string) => {
      const session = await openSession(browser, role, options);
      sessions.push(session);
      return session;
    });
    const failed = testInfo.status !== testInfo.expectedStatus;
    for (const [index, session] of sessions.entries()) {
      if (failed) await attachSessionEvidence(session, testInfo, index);
      await deleteAccountBestEffort(session);
      await session.context.close();
    }
  },
});

export { expect };

/** Franja que la UI propone según la hora del navegador (6-18 h = día). */
export async function currentFranja(page: Page): Promise<'DIA' | 'NOCHE'> {
  const hour = await page.evaluate(() => new Date().getHours());
  const DAY_START_HOUR = 6;
  const NIGHT_START_HOUR = 18;
  return hour >= DAY_START_HOUR && hour < NIGHT_START_HOUR ? 'DIA' : 'NOCHE';
}

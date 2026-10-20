import type { Locator, Page } from '@playwright/test';
import { test, expect, currentFranja, settle, type Session } from './support';

const ACTION_TIMEOUT_MS = 8_000;
const MOBILE_PROJECT = 'stg-mobile';
const MOBILE_SHEET_BUG =
  'BUG REAL: en móvil la barra de navegación inferior tapa los botones de las hojas de denuncia/bloqueo (SHEET_CLASS en UserSafetyActions.tsx)';

interface FeedScenario {
  readonly viewer: Session;
  readonly entry: Locator;
  readonly message: string;
}

type StartSession = (role: string) => Promise<Session>;

async function openFeedWithOtherUsersWhisper(startSession: StartSession): Promise<FeedScenario> {
  const author = await startSession('safetyB');
  const viewer = await startSession('safetyA');
  const message = `Whisper de B ${Date.now()}`;

  const created = await author.page.request.post('/api/posts/create', {
    data: { mensaje: message, franja: await currentFranja(author.page), is_private: false },
  });
  expect(created.status()).toBe(201);

  await viewer.page.goto('/feed');
  await settle(viewer.page);
  const entry = viewer.page.getByRole('article').filter({ hasText: message });
  await expect(entry).toBeVisible();
  return { viewer, entry, message };
}

async function openOptionsMenu(page: Page, entry: Locator, item: string | RegExp): Promise<void> {
  await entry.getByRole('button', { name: 'Más opciones' }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

test.describe('seguridad entre personas', () => {
  test('A denuncia el whisper público de B', async ({ startSession }, testInfo) => {
    test.fail(testInfo.project.name === MOBILE_PROJECT, MOBILE_SHEET_BUG);
    const { viewer, entry } = await openFeedWithOtherUsersWhisper(startSession);
    const { page } = viewer;

    await openOptionsMenu(page, entry, 'Denunciar');
    const sheet = page.getByRole('dialog', { name: 'Denunciar whisper' });
    await sheet.getByLabel('Acoso').check();
    const request = page.waitForResponse((res) => res.url().endsWith('/api/reports') && res.request().method() === 'POST');
    await sheet.getByRole('button', { name: 'Enviar denuncia' }).click({ timeout: ACTION_TIMEOUT_MS });

    expect((await request).ok()).toBe(true);
    await expect(sheet.getByRole('status')).toContainText('Gracias. Revisaremos tu denuncia.');
  });

  test('A bloquea a B: su whisper público desaparece del feed de A, también tras recargar', async ({ startSession }, testInfo) => {
    test.fail(testInfo.project.name === MOBILE_PROJECT, MOBILE_SHEET_BUG);
    const { viewer, entry, message } = await openFeedWithOtherUsersWhisper(startSession);
    const { page } = viewer;

    await openOptionsMenu(page, entry, /^Bloquear a/);
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText('¿Bloquear a');
    const request = page.waitForResponse((res) => res.url().endsWith('/api/blocks') && res.request().method() === 'POST');
    await confirm.getByRole('button', { name: 'Bloquear', exact: true }).click({ timeout: ACTION_TIMEOUT_MS });

    expect((await request).ok()).toBe(true);
    await expect(page.getByText(message)).toBeHidden();

    await page.reload();
    await settle(page);
    await expect(page.getByRole('group', { name: 'Filtrar whispers' })).toBeVisible();
    await expect(page.getByText(message)).toBeHidden();
  });
});

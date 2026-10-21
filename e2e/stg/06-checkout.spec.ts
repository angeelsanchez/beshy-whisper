import type { Page } from '@playwright/test';
import { test, expect, settle } from './support';

const STRIPE_HOST = /checkout\.stripe\.com/;
const STRIPE_REDIRECT_TIMEOUT_MS = 45_000;
const RETURN_TIMEOUT_MS = 90_000;
const PLAN_ACTIVATION_TIMEOUT_MS = 60_000;
const PLAN_POLL_INTERVAL_MS = 3_000;
const TEST_CARD = '4242424242424242';
const TEST_EXPIRY = '12 / 34';
const TEST_CVC = '123';
const TEST_POSTAL_CODE = '30001';

async function revealCardFields(page: Page): Promise<void> {
  const cardNumber = page.locator('#cardNumber');
  if (await cardNumber.isVisible().catch(() => false)) return;
  const cardOption = page.locator('#payment-method-label-card');
  await cardOption.waitFor({ state: 'visible' });
  const box = await cardOption.boundingBox();
  if (!box) throw new Error('La opción de tarjeta de Stripe no tiene caja visible');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await cardNumber.waitFor({ state: 'visible' });
}

async function payWithTestCard(page: Page): Promise<void> {
  await revealCardFields(page);
  await page.locator('#cardNumber').fill(TEST_CARD);
  await page.locator('#cardExpiry').fill(TEST_EXPIRY);
  await page.locator('#cardCvc').fill(TEST_CVC);
  await page.locator('#billingName').fill('QA Tester');
  const postal = page.locator('#billingPostalCode');
  if (await postal.isVisible().catch(() => false)) await postal.fill(TEST_POSTAL_CODE);
  await page.locator('#termsOfServiceConsentCheckbox').check({ force: true });
  await page.getByTestId('hosted-payment-submit-button').click();
}

test.describe('checkout de Stripe (modo test)', () => {
  test('Plus mensual: pago con 4242 y el perfil pasa a Plus', async ({ startSession }) => {
    test.setTimeout(240_000);
    const { page } = await startSession('checkout');

    await page.goto('/profile');
    await expect(page.getByRole('region', { name: 'Base' })).toBeVisible();

    await page.goto('/precios');
    await settle(page);
    await page.getByRole('button', { name: 'Mensual' }).click();
    await expect(page.getByText('5,99€/mes')).toBeVisible();
    await page.getByRole('button', { name: 'Suscribirme a Plus' }).click();
    // With founder slots left, a user who hasn't published yet is offered free Pro first.
    const founderOffer = page.getByRole('dialog', { name: /Todavía puedes ser miembro fundador/ });
    if (await founderOffer.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await founderOffer.getByRole('button', { name: 'Pagar igualmente' }).click();
    }

    await page.waitForURL(STRIPE_HOST, { timeout: STRIPE_REDIRECT_TIMEOUT_MS });
    await payWithTestCard(page);

    await page.waitForURL(/\/precios\?checkout=success/, { timeout: RETURN_TIMEOUT_MS });
    await expect(page.getByRole('status').filter({ hasText: 'Tu suscripción se está activando' })).toBeVisible();

    await expect
      .poll(
        async () => {
          const res = await page.request.get('/api/user/plan');
          return res.ok() ? ((await res.json()) as { planCode: string }).planCode : 'error';
        },
        { timeout: PLAN_ACTIVATION_TIMEOUT_MS, intervals: [PLAN_POLL_INTERVAL_MS] },
      )
      .toBe('plus');

    await expect(async () => {
      await page.goto('/profile');
      await expect(page.getByRole('region', { name: 'Plus' })).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: PLAN_ACTIVATION_TIMEOUT_MS, intervals: [PLAN_POLL_INTERVAL_MS] });
  });
});

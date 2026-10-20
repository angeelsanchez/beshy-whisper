import { test, expect, settle } from './support';

const BASE_HABIT_LIMIT = 3;
const UPGRADE_TITLE = 'Esta función es de Plus/Pro';
const PRICE_GAP_COPY = /Por 5\s*€\s*más al año/;

interface UpgradeBody {
  readonly error: string;
  readonly upgradeRequired: boolean;
}

test.describe('límites del plan Base', () => {
  test('el cuarto hábito abre la hoja de mejora de plan', async ({ startSession }) => {
    const { page } = await startSession('gating');

    for (let i = 1; i <= BASE_HABIT_LIMIT; i++) {
      const res = await page.request.post('/api/habits', { data: { name: `Hábito ${i}` } });
      expect(res.status()).toBe(201);
    }

    await page.goto('/habits/new');
    await settle(page);
    await page.getByRole('button', { name: /^Ejercicio/ }).click();
    await page.getByPlaceholder('Ej: después de desayunar').fill('después de desayunar');
    await page.getByPlaceholder('Ej: leo 20 minutos').fill('hago diez flexiones');
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await page.getByRole('button', { name: 'Crear hábito' }).click();

    const sheet = page.getByRole('dialog', { name: UPGRADE_TITLE });
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText(`hasta ${BASE_HABIT_LIMIT} hábitos activos`);

    const habits = await page.request.get('/api/habits');
    const { habits: list } = (await habits.json()) as { habits: unknown[] };
    expect(list).toHaveLength(BASE_HABIT_LIMIT);

    await sheet.getByRole('link', { name: 'Ver planes' }).click();
    await expect(page).toHaveURL(/\/precios/);
    await expect(page.getByText(PRICE_GAP_COPY)).toBeVisible();
  });

  test('la API rechaza el cuarto hábito con 403 upgradeRequired', async ({ startSession }) => {
    const { page } = await startSession('gating2');
    for (let i = 1; i <= BASE_HABIT_LIMIT; i++) {
      expect((await page.request.post('/api/habits', { data: { name: `Hábito ${i}` } })).status()).toBe(201);
    }

    const res = await page.request.post('/api/habits', { data: { name: 'Hábito 4' } });
    expect(res.status()).toBe(403);
    const body = (await res.json()) as UpgradeBody;
    expect(body.upgradeRequired).toBe(true);
    expect(body.error).toMatch(/Mejora tu plan/);
  });

  test('la página de precios muestra la diferencia Plus a Pro sin iniciar sesión', async ({ page }) => {
    await page.goto('/precios');
    await expect(page.getByRole('heading', { level: 3, name: 'Base' })).toBeVisible();
    await expect(page.getByText(PRICE_GAP_COPY)).toBeVisible();
    await expect(page.getByText('Hábitos: 3 activos')).toBeVisible();
    await expect(page.getByText('Hábitos: 10 activos')).toBeVisible();
    await expect(page.getByText('Hábitos: ilimitados')).toBeVisible();
  });
});

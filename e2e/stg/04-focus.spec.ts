import { test, expect, settle } from './support';

test.describe('foco', () => {
  test('inicia, pausa, reanuda y abandona una sesión (el servidor guarda el estado)', async ({ startSession }) => {
    const { page } = await startSession('focus');
    const running = page.getByRole('region', { name: 'Sesión de foco en curso' });
    const setup = page.getByRole('region', { name: 'Preparar sesión de foco' });

    await page.goto('/focus');
    await settle(page);
    await expect(setup).toBeVisible();
    await page.getByRole('button', { name: 'Empezar' }).click();

    await expect(running).toBeVisible();
    await expect(running.getByRole('timer')).toBeVisible();
    await expect(running.getByText('25 min')).toBeVisible();

    await running.getByRole('button', { name: 'Pausar' }).click();
    await expect(running.getByText('En pausa')).toBeVisible();

    await page.reload();
    await expect(running).toBeVisible();
    await expect(running.getByText('En pausa')).toBeVisible();

    await running.getByRole('button', { name: 'Reanudar' }).click();
    await expect(running.getByRole('button', { name: 'Pausar' })).toBeVisible();
    await expect(running.getByText('En pausa')).toBeHidden();

    await running.getByRole('button', { name: 'Abandonar sesión' }).click();
    await running.getByRole('button', { name: 'Sí, abandonar' }).click();
    await expect(setup).toBeVisible();

    await page.reload();
    await expect(setup).toBeVisible();
    await expect(page.getByRole('region', { name: 'Historial de foco' })).toContainText('Hoy, 0 min');
  });

  test('terminar antes de un minuto no suma y ofrece cerrar la nota', async ({ startSession }) => {
    const { page } = await startSession('focus2');

    await page.goto('/focus');
    await settle(page);
    await page.getByRole('button', { name: 'Libre' }).click();
    await page.getByRole('button', { name: 'Empezar' }).click();

    const running = page.getByRole('region', { name: 'Sesión de foco en curso' });
    await expect(running.getByText('Sesión libre')).toBeVisible();
    await running.getByRole('button', { name: 'Terminar' }).click();

    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText('Menos de un minuto: esta vez no suma.')).toBeVisible();
    await sheet.getByRole('button', { name: 'Ahora no' }).click();
    await expect(page.getByRole('region', { name: 'Preparar sesión de foco' })).toBeVisible();
  });
});

import { test, expect, settle } from './support';

test.describe('sapo', () => {
  test('nombra el sapo, marca el paso de 2 minutos y se lo come', async ({ startSession }) => {
    const { page } = await startSession('sapo');
    const title = `Declarar impuestos ${Date.now()}`;

    await page.goto('/sapo');
    await settle(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Sapo' })).toBeVisible();

    await page.getByRole('textbox', { name: '¿Cuál es tu sapo hoy?' }).fill(title);
    await page.getByRole('textbox', { name: /Primer paso de 2 minutos/ }).fill('Abrir el portal y buscar el modelo');
    await page.getByRole('button', { name: 'Nombrar sapo' }).click();

    const article = page.getByRole('article');
    await expect(article.getByText(title)).toBeVisible();
    await expect(article.getByText('Empieza por aquí. Solo son dos minutos.')).toBeVisible();

    await article.getByRole('button', { name: 'Marcar primer paso como hecho' }).click();
    await expect(article.getByText('Primer paso hecho. Eso ya cuenta como victoria.')).toBeVisible();
    await expect(article.getByRole('button', { name: 'Desmarcar primer paso' })).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await expect(page.getByText('Primer paso hecho. Eso ya cuenta como victoria.')).toBeVisible();

    await page.getByRole('button', { name: 'Me lo he comido' }).click();
    await expect(page.getByText('Sapo comido.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reabrir sapo' })).toBeVisible();

    await page.reload();
    await expect(page.getByText('Sapo comido.')).toBeVisible();
    await expect(page.getByText(title)).toBeVisible();
  });
});

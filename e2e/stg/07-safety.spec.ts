import { test, expect, currentFranja, settle } from './support';

test.describe('seguridad entre personas', () => {
  test('A denuncia y bloquea a B: el whisper público de B desaparece del feed de A', async ({ startSession }) => {
    const userB = await startSession('safetyB');
    const userA = await startSession('safetyA');
    const message = `Whisper de B ${Date.now()}`;

    const created = await userB.page.request.post('/api/posts/create', {
      data: { mensaje: message, franja: await currentFranja(userB.page), is_private: false },
    });
    expect(created.status()).toBe(201);

    const { page } = userA;
    await page.goto('/feed');
    await settle(page);
    const entry = page.getByRole('article').filter({ hasText: message });
    await expect(entry).toBeVisible();

    await entry.getByRole('button', { name: 'Más opciones' }).click();
    await page.getByRole('menuitem', { name: 'Denunciar' }).click();
    const reportSheet = page.getByRole('dialog', { name: 'Denunciar whisper' });
    await reportSheet.getByLabel('Acoso').check();
    const reportRequest = page.waitForResponse((res) => res.url().endsWith('/api/reports') && res.request().method() === 'POST');
    await reportSheet.getByRole('button', { name: 'Enviar denuncia' }).click();
    expect((await reportRequest).ok()).toBe(true);
    await expect(reportSheet.getByRole('status')).toContainText('Gracias. Revisaremos tu denuncia.');
    await reportSheet.getByRole('button', { name: 'Cerrar' }).click();

    await entry.getByRole('button', { name: 'Más opciones' }).click();
    await page.getByRole('menuitem', { name: /^Bloquear a/ }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText('¿Bloquear a');
    const blockRequest = page.waitForResponse((res) => res.url().endsWith('/api/blocks') && res.request().method() === 'POST');
    await confirm.getByRole('button', { name: 'Bloquear', exact: true }).click();
    expect((await blockRequest).ok()).toBe(true);

    await expect(page.getByText(message)).toBeHidden();

    await page.reload();
    await settle(page);
    await expect(page.getByRole('group', { name: 'Filtrar whispers' })).toBeVisible();
    await expect(page.getByText(message)).toBeHidden();
  });
});

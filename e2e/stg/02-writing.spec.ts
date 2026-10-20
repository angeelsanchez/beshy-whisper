import { test, expect, currentFranja, settle } from './support';

const WHISPER_FIELD = 'Escribe tu whisper aquí';
const PRIVATE_LABEL = 'Este susurro es solo para mí';

interface StoredEntry {
  readonly mensaje: string;
  readonly is_private: boolean;
  readonly franja: string;
}

test.describe('escritura', () => {
  test('crea un whisper privado en la franja actual y alterna el modo guiado', async ({ startSession }) => {
    const { page } = await startSession('writer');
    const franja = await currentFranja(page);
    const message = `Privado e2e ${Date.now()}`;

    await page.goto('/create');
    await settle(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Crear whisper' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: franja === 'DIA' ? 'Whisper de la mañana' : 'Whisper de la noche' })).toBeVisible();

    const guided = page.getByRole('button', { name: 'Modo guiado' });
    const freeText = page.getByRole('textbox', { name: WHISPER_FIELD });
    await expect(guided).toHaveAttribute('aria-pressed', 'false');
    await expect(freeText).toBeVisible();

    await guided.click();
    await expect(guided).toHaveAttribute('aria-pressed', 'true');
    await expect(freeText).toBeHidden();
    await expect(page.getByRole('button', { name: 'Editar preguntas' })).toBeVisible();

    await guided.click();
    await expect(guided).toHaveAttribute('aria-pressed', 'false');
    await expect(freeText).toBeVisible();

    await freeText.fill(message);
    await page.getByLabel(PRIVATE_LABEL).check();
    const created = page.waitForResponse((res) => res.url().endsWith('/api/posts/create') && res.request().method() === 'POST');
    await page.getByRole('button', { name: 'Guardar susurro' }).click();

    const response = await created;
    expect(response.status()).toBe(201);
    expect(response.request().postDataJSON()).toMatchObject({ mensaje: message, franja, is_private: true });
    await expect(page.getByText('Guardado.')).toBeVisible();

    const stored = await page.request.get('/api/feed?limit=50');
    const { entries } = (await stored.json()) as { entries: StoredEntry[] };
    expect(entries.find((entry) => entry.mensaje === message)).toMatchObject({ is_private: true, franja });
  });

  test('no permite una segunda publicación en la misma franja', async ({ startSession }) => {
    const { page } = await startSession('writer2');
    const franja = await currentFranja(page);
    const payload = { mensaje: 'Primera e2e', franja, is_private: true };

    const first = await page.request.post('/api/posts/create', { data: payload });
    expect(first.status()).toBe(201);
    const second = await page.request.post('/api/posts/create', { data: { ...payload, mensaje: 'Segunda e2e' } });
    expect(second.status()).toBe(409);
  });

  // BUG REAL (ver informe T6): el perfil lee `entries` con el cliente anon y la RLS
  // oculta las filas privadas, así que el autor nunca ve sus propios whispers privados.
  // Cuando se corrija, Playwright avisará de que este test "esperado como fallo" pasa.
  test('el autor ve su propio whisper privado en su perfil', async ({ startSession }) => {
    test.fail(true, 'Los whispers privados no aparecen en el perfil del propio autor (RLS anon en profile/page.tsx)');
    const { page } = await startSession('writer3');
    const message = `Privado visible ${Date.now()}`;
    const res = await page.request.post('/api/posts/create', {
      data: { mensaje: message, franja: await currentFranja(page), is_private: true },
    });
    expect(res.status()).toBe(201);

    await page.goto('/profile');
    await expect(page.getByText(message)).toBeVisible();
  });
});

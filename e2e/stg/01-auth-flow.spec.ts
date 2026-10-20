import { test, expect, loginWithUi, paceAuth, randomSuffix, registerAccount, uniqueEmail, TEST_PASSWORD, settle } from './support';

test.describe('auth: registro, login y cierre de sesión', () => {
  test('una persona nueva se registra, entra y sale', async ({ page }) => {
    const email = uniqueEmail('auth');
    const name = `QA auth ${randomSuffix()}`;

    await page.goto('/login');
    await settle(page);
    await page.getByRole('tab', { name: 'Registrar' }).click();
    await page.waitForFunction(() => 'grecaptcha' in globalThis);

    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(TEST_PASSWORD);
    await page.getByLabel('Confirmar contraseña').fill(TEST_PASSWORD);
    await page.getByLabel('Nombre (opcional)').fill(name);
    await paceAuth('register');
    await page.getByRole('button', { name: 'Registrar' }).click();

    await expect(page.getByRole('status')).toContainText(/Registro exitoso\. Tu identificador es BSY\d+/);

    await loginWithUi(page, { email, password: TEST_PASSWORD });
    await expect(page).toHaveURL(/\/feed/);
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();

    await page.goto('/profile');
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar sesión' }).click();

    await expect(page).toHaveURL(/\/login/);
    const session = await page.request.get('/api/auth/session');
    expect(await session.json()).toEqual({});

    await page.goto('/profile');
    await expect(page).not.toHaveURL(/\/profile/);
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeHidden();
  });

  test('una contraseña incorrecta no inicia sesión', async ({ page, context }) => {
    const account = await registerAccount(context, 'authbad');
    await page.goto('/login');
    await settle(page);
    await page.waitForFunction(() => 'grecaptcha' in globalThis);
    await page.getByLabel('Email').fill(account.email);
    await page.getByLabel('Contraseña', { exact: true }).fill('WrongPassword999!');
    await paceAuth('login');
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page.locator('#form-error')).toContainText('Credenciales incorrectas');
    await expect(page).toHaveURL(/\/login/);
  });
});

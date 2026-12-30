import { expect, test } from '@playwright/test';

import {
  buildPaginatedEnvelope,
  buildSuccessEnvelope,
  buildValidationErrorEnvelope,
} from '../contracts/backend-contract.registry';
import {
  buildAuthLoginPayload,
  createMockJwt,
  DEFAULT_ADMIN_MENUS,
  setupAuthenticatedSession,
  TEST_USER_CREDENTIALS,
} from './fixtures/auth.fixture';
import { installContractMock, isRealApiMode } from './helpers/contract-mock';

test.describe('Authentication lifecycle & 401 refresh', () => {
  test('shows validation feedback on empty login submit', async ({ page }) => {
    await installContractMock(page);
    await page.goto('/login');

    await page.getByRole('button', { name: /iniciar sesión/i }).click();
    await expect(
      page.getByText('El nombre de usuario es requerido'),
    ).toBeVisible();
    await expect(page.getByText('La contraseña es requerida')).toBeVisible();
  });

  test('displays error and stays on /login on 401 invalid credentials', async ({
    page,
  }) => {
    test.skip(isRealApiMode(), 'Deterministic invalid-credentials mock test');

    await installContractMock(page, {
      handlers: {
        'auth.refreshToken': () => ({
          status: 401,
          body: buildValidationErrorEnvelope(
            'No refresh cookie',
            401,
            'Unauthorized',
          ),
        }),
        'auth.login': () => ({
          status: 401,
          body: buildValidationErrorEnvelope(
            'Credenciales inválidas',
            401,
            'Unauthorized',
          ),
        }),
      },
    });

    await page.goto('/login');
    await page
      .getByLabel('Usuario', { exact: true })
      .fill(TEST_USER_CREDENTIALS.username);
    await page.getByLabel('Contraseña', { exact: true }).fill('WrongPass1!');
    await page.getByRole('button', { name: /iniciar sesión/i }).click();

    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText('Credenciales inválidas')).toBeVisible();
  });

  test('logs in, refreshes transparently on expired 401, and logs out cleanly', async ({
    page,
  }) => {
    test.skip(
      isRealApiMode(),
      'Deterministic refresh-token rotation mock test',
    );

    let usersAttempt = 0;
    let refreshAttempt = 0;
    const { requests } = await installContractMock(page, {
      handlers: {
        'auth.login': () => ({
          body: buildSuccessEnvelope(
            buildAuthLoginPayload(createMockJwt(3600)),
          ),
        }),
        'security.menus': () => ({
          body: buildSuccessEnvelope({
            menus: DEFAULT_ADMIN_MENUS,
            profile_img: null,
          }),
        }),
        'auth.logout': () => ({
          body: buildSuccessEnvelope(null),
        }),
      },
      onRequest: req => {
        if (req.specId === 'auth.refreshToken') {
          refreshAttempt += 1;
          if (refreshAttempt === 1) {
            return {
              status: 401,
              body: buildValidationErrorEnvelope(
                'No initial session',
                401,
                'Unauthorized',
              ),
            };
          }
          return {
            body: buildSuccessEnvelope(
              buildAuthLoginPayload(createMockJwt(7200)),
            ),
          };
        }
        if (req.specId === 'admin.users.list') {
          usersAttempt += 1;
          if (usersAttempt === 1) {
            return {
              status: 401,
              body: buildValidationErrorEnvelope(
                'Token expirado',
                401,
                'Unauthorized',
              ),
            };
          }
          return {
            body: buildPaginatedEnvelope([
              {
                id: 'u-1',
                user_name: 'ana.admin',
                email: 'ana@example.com',
                is_validated: true,
                id_status: 'st-1',
                status: {
                  id: 'st-1',
                  name: 'Activo',
                  state_color: '#10b981',
                  text_color: '#ffffff',
                },
              },
            ]),
          };
        }
        return undefined;
      },
    });

    await page.goto('/login');
    await page
      .getByLabel('Usuario', { exact: true })
      .fill(TEST_USER_CREDENTIALS.username);
    await page
      .getByLabel('Contraseña', { exact: true })
      .fill(TEST_USER_CREDENTIALS.password);
    await page.getByRole('button', { name: /iniciar sesión/i }).click();

    await expect(page).toHaveURL(/\/dashboard/);

    // Navigate via SPA navbar menu to keep in-memory token and trigger 401 -> refresh -> retry
    await page.getByRole('menuitem', { name: 'Administración' }).click();
    await page.getByRole('menuitem', { name: 'Usuarios' }).click();

    await expect(page).toHaveURL(/\/admin\/user-role/);
    await expect(page.getByText('ana.admin')).toBeVisible();

    const refreshCalls = requests.filter(r => r.specId === 'auth.refreshToken');
    expect(refreshCalls.length).toBe(2);

    // Logout via user menu
    await page.getByRole('button', { name: 'Menú de usuario' }).click();
    await page.getByText('Cerrar sesión').click();

    await expect(page).toHaveURL(/\/login/);
    expect(requests.some(r => r.specId === 'auth.logout')).toBe(true);
  });

  test('restores in-memory session across F5 reload via refresh-token and reloads menus', async ({
    page,
  }) => {
    test.skip(isRealApiMode(), 'Deterministic F5 refresh-token mock test');

    const { requests } = await setupAuthenticatedSession(page, {
      menus: DEFAULT_ADMIN_MENUS,
    });

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(
      page.getByText('Panel de Control & Operaciones'),
    ).toBeVisible();
    await expect(
      page.getByRole('menuitem', { name: 'Administración' }),
    ).toBeVisible();

    const refreshBeforeReload = requests.filter(
      r => r.specId === 'auth.refreshToken',
    ).length;
    const menusBeforeReload = requests.filter(
      r => r.specId === 'security.menus',
    ).length;

    const refreshPromise = page.waitForResponse(
      res =>
        res.url().includes('/api/v1/auth/refresh-token') &&
        res.request().method() === 'POST',
    );
    const menusPromise = page.waitForResponse(
      res =>
        res.url().includes('/api/v1/security/menus') &&
        res.request().method() === 'GET',
    );

    await page.reload();

    const [refreshRes, menusRes] = await Promise.all([
      refreshPromise,
      menusPromise,
    ]);
    expect(refreshRes.status()).toBe(200);
    expect(menusRes.status()).toBe(200);

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(
      page.getByText('Panel de Control & Operaciones'),
    ).toBeVisible();
    await expect(
      page.getByRole('menuitem', { name: 'Administración' }),
    ).toBeVisible();

    expect(
      requests.filter(r => r.specId === 'auth.refreshToken').length,
    ).toBeGreaterThan(refreshBeforeReload);
    expect(
      requests.filter(r => r.specId === 'security.menus').length,
    ).toBeGreaterThan(menusBeforeReload);
  });
});

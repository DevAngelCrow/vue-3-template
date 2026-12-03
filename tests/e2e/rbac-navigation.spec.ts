import { expect, test } from '@playwright/test';

import {
  DEFAULT_ADMIN_MENUS,
  setupAuthenticatedSession,
} from './fixtures/auth.fixture';
import { installContractMock, isRealApiMode } from './helpers/contract-mock';

test.describe('RBAC navigation & route protection', () => {
  test('redirects unauthenticated users to /login?redirect=...', async ({
    page,
  }) => {
    await installContractMock(page);
    await page.goto('/admin/user-role');

    await expect(page).toHaveURL(
      /\/login\?redirect=(?:%2F|\/)admin(?:%2F|\/)user-role/,
    );
  });

  test('renders dynamic menu from security/menus, allows authorized route, and blocks unauthorized route', async ({
    page,
  }) => {
    test.skip(isRealApiMode(), 'Deterministic RBAC menu test');

    await setupAuthenticatedSession(page, {
      menus: DEFAULT_ADMIN_MENUS,
    });

    await page.goto('/dashboard');
    await expect(
      page.getByRole('menuitem', { name: 'Administración' }),
    ).toBeVisible();
    await expect(
      page.getByRole('menuitem', { name: 'Catálogos' }),
    ).toBeVisible();

    // Authorized route in DEFAULT_ADMIN_MENUS
    await page.goto('/admin/user-role');
    await expect(page).toHaveURL(/\/admin\/user-role/);

    // Unauthorized route (/admin/audit-logs is NOT in DEFAULT_ADMIN_MENUS)
    await page.goto('/admin/audit-logs');
    await expect(page).toHaveURL(/\/not-found/);
  });
});

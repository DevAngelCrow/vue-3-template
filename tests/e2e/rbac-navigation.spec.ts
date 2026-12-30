import { expect, test } from '@playwright/test';

import type { Menu } from '@/core/interfaces/userState.store.interface';

import {
  DEFAULT_ADMIN_MENUS,
  setupAuthenticatedSession,
} from './fixtures/auth.fixture';
import { installContractMock, isRealApiMode } from './helpers/contract-mock';

const OVERFLOW_ADMIN_MENUS: Menu[] = [
  ...Array.from({ length: 6 }, (_, idx) => ({
    id: `menu-extra-${idx + 1}`,
    name: `Módulo Operativo ${idx + 1}`,
    description: `Módulo de relleno ${idx + 1}`,
    active: true,
    show: true,
    icon: 'pi pi-briefcase',
    uri: `/dashboard`,
    order: idx + 1,
    title: `Módulo Operativo ${idx + 1}`,
    parent: null,
    required_auth: true,
    children: [],
  })),
  ...DEFAULT_ADMIN_MENUS.map((menu, idx) => ({ ...menu, order: idx + 7 })),
];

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

    const catalogsMenuItem = page.getByRole('menuitem', { name: 'Catálogos' });
    if (
      (await catalogsMenuItem.count()) > 0 &&
      (await catalogsMenuItem.isVisible())
    ) {
      await expect(catalogsMenuItem).toBeVisible();
    } else {
      const hamburger = page.getByRole('button', {
        name: 'Abrir menú de navegación',
      });
      await expect(hamburger).toBeVisible();
      await hamburger.click();
      await expect(page.getByText('Catálogos', { exact: true })).toBeVisible();
      const closeBtn = page.getByRole('button', { name: 'Cerrar menú' });
      await closeBtn.click();
      await expect(closeBtn).toBeHidden();
    }

    // Authorized route in DEFAULT_ADMIN_MENUS
    await page.goto('/admin/user-role');
    await expect(page).toHaveURL(/\/admin\/user-role/);

    // Unauthorized route (/admin/audit-logs is NOT in DEFAULT_ADMIN_MENUS)
    await page.goto('/admin/audit-logs');
    await expect(page).toHaveURL(/\/not-found/);
  });

  test('exposes overflowing menu items in sidebar drawer when top menubar overflows', async ({
    page,
  }) => {
    test.skip(isRealApiMode(), 'Deterministic overflow drawer mock test');

    await setupAuthenticatedSession(page, {
      menus: OVERFLOW_ADMIN_MENUS,
    });

    await page.goto('/dashboard');

    const topAdminItem = page.getByRole('menuitem', {
      name: 'Administración',
    });
    if ((await topAdminItem.count()) > 0 && (await topAdminItem.isVisible())) {
      await expect(topAdminItem).toBeVisible();
    } else {
      const hamburger = page.getByRole('button', {
        name: 'Abrir menú de navegación',
      });
      await expect(hamburger).toBeVisible();
      await hamburger.click();
      await expect(
        page.getByText('Administración', { exact: true }),
      ).toBeVisible();

      const closeDrawerBtn = page.getByRole('button', { name: 'Cerrar menú' });
      await closeDrawerBtn.click();
      await expect(closeDrawerBtn).toBeHidden();
    }

    await page.goto('/admin/routes-administration');
    await expect(page).toHaveURL(/\/admin\/routes-administration/);
    await expect(
      page.getByRole('heading', { name: 'Rutas', exact: true }),
    ).toBeVisible();
  });

  test('hides admin menus for limited role and redirects unauthorized routes to /not-found', async ({
    page,
  }) => {
    test.skip(isRealApiMode(), 'Deterministic limited-role RBAC mock test');

    await setupAuthenticatedSession(page, {
      menus: [],
    });

    await page.goto('/dashboard');
    await expect(
      page.getByText('Panel de Control & Operaciones'),
    ).toBeVisible();
    await expect(
      page.getByRole('menuitem', { name: 'Administración' }),
    ).toHaveCount(0);

    const hamburger = page.getByRole('button', {
      name: 'Abrir menú de navegación',
    });
    if ((await hamburger.count()) > 0 && (await hamburger.isVisible())) {
      await hamburger.click();
      await expect(
        page.getByText('Administración', { exact: true }),
      ).toHaveCount(0);
      await page.getByRole('button', { name: 'Cerrar menú' }).click();
    }

    await page.goto('/admin/routes-administration');
    await expect(page).toHaveURL(/\/not-found/);

    await page.goto('/admin/user-role');
    await expect(page).toHaveURL(/\/not-found/);
  });
});

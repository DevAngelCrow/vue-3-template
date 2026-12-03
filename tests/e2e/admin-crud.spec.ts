import { expect, test } from '@playwright/test';

import { buildPaginatedEnvelope } from '../contracts/backend-contract.registry';
import { setupAuthenticatedSession } from './fixtures/auth.fixture';
import { isRealApiMode } from './helpers/contract-mock';

test.describe('Admin CRUD flows (P0 contract regressions)', () => {
  test('searches users using query param `name` instead of `filter_name` (P0 #1)', async ({
    page,
  }) => {
    test.skip(isRealApiMode(), 'Deterministic users search mock test');

    const users = [
      {
        id: 'u-1',
        user_name: 'carlos.ramirez',
        email: 'carlos@example.com',
        is_validated: true,
        id_status: 'st-1',
        status: {
          id: 'st-1',
          name: 'Activo',
          state_color: '#10b981',
          text_color: '#ffffff',
        },
      },
    ];

    const { requests } = await setupAuthenticatedSession(page, {
      handlers: {
        'admin.users.list': req => {
          const nameFilter = req.query['name'];
          const filtered = nameFilter
            ? users.filter(u =>
                u.user_name.toLowerCase().includes(nameFilter.toLowerCase()),
              )
            : users;
          return { body: buildPaginatedEnvelope(filtered) };
        },
      },
    });

    await page.goto('/admin/user-role');
    await expect(page.getByText('carlos.ramirez')).toBeVisible();

    await page.getByLabel('Buscar...').fill('carlos');
    await page.getByRole('button', { name: 'Buscar' }).click();

    await expect
      .poll(() =>
        requests.some(
          r => r.specId === 'admin.users.list' && r.query['name'] === 'carlos',
        ),
      )
      .toBe(true);

    for (const req of requests.filter(r => r.specId === 'admin.users.list')) {
      expect(req.query).not.toHaveProperty('filter_name');
    }
  });

  test('lists routes without forbidden query params (P0 #2) and loads paginated parent routes (P0 #3)', async ({
    page,
  }) => {
    test.skip(
      isRealApiMode(),
      'Deterministic routes list & parent dropdown mock test',
    );

    const routesData = [
      {
        id: 'route-parent-1',
        name: 'Administración',
        description: 'Grupo admin',
        active: true,
        show: true,
        id_parent: null,
        icon: 'pi pi-shield',
        uri: '/admin',
        order: 1,
        title: 'Administración',
        parent: null,
        permissions: [],
        required_auth: true,
      },
    ];

    const { requests } = await setupAuthenticatedSession(page, {
      handlers: {
        'admin.routes.list': () => ({
          body: buildPaginatedEnvelope(routesData),
        }),
        'admin.categoryPermissions.list': () => ({
          body: buildPaginatedEnvelope([]),
        }),
      },
    });

    await page.goto('/admin/routes-administration');
    await expect(page.getByText('/admin', { exact: true })).toBeVisible();

    const routeListRequests = requests.filter(
      r => r.specId === 'admin.routes.list',
    );
    expect(routeListRequests.length).toBeGreaterThanOrEqual(2);
    for (const req of routeListRequests) {
      expect(req.query).not.toHaveProperty('show');
      expect(req.query).not.toHaveProperty('required_auth');
    }

    const parentDropdownReq = routeListRequests.find(
      r => r.query['per_page'] === '100',
    );
    expect(parentDropdownReq).toBeDefined();
  });
});

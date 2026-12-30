import { expect, test } from '@playwright/test';

import type { ApiResponseGeneric } from '@/core/services/interfaces/apiResponseGeneric.interface';
import type { RoutesResponse } from '@/modules/admin/interfaces/routes/routes.response.interface';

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

  test('paginates routes across pages via AppPaginator and validates X-Total-Count and Link headers', async ({
    page,
  }) => {
    test.skip(isRealApiMode(), 'Deterministic routes multi-page mock test');

    const allRoutes: RoutesResponse[] = Array.from({ length: 25 }, (_, i) => ({
      id: `route-${i + 1}`,
      name: `Ruta ${i + 1}`,
      description: `Descripción ruta ${i + 1}`,
      active: true,
      show: true,
      id_parent: null,
      icon: 'pi pi-sitemap',
      uri: `/module/route-${i + 1}`,
      order: i + 1,
      title: `Ruta ${i + 1}`,
      parent: null,
      permissions: [],
      required_auth: true,
    }));

    await setupAuthenticatedSession(page, {
      handlers: {
        'admin.routes.list': req => {
          const pageNum = Number(req.query['page'] || 1);
          const perPage = Number(req.query['per_page'] || 10);
          const start = (pageNum - 1) * perPage;
          const slice = allRoutes.slice(start, start + perPage);
          return {
            body: buildPaginatedEnvelope(slice, {
              page: pageNum,
              per_page: perPage,
              total_items: allRoutes.length,
            }),
          };
        },
        'admin.categoryPermissions.list': () => ({
          body: buildPaginatedEnvelope([]),
        }),
      },
    });

    const page1Promise = page.waitForResponse(res => {
      if (
        !res.url().includes('/api/v1/security/routes') ||
        res.request().method() !== 'GET'
      ) {
        return false;
      }
      const params = new URL(res.url()).searchParams;
      return params.get('page') === '1' && params.get('per_page') === '10';
    });

    await page.goto('/admin/routes-administration');

    const page1Res = await page1Promise;
    expect(page1Res.status()).toBe(200);
    const page1Body =
      (await page1Res.json()) as ApiResponseGeneric<RoutesResponse>;
    expect(page1Body.meta.total_items).toBe(25);
    expect(page1Body.meta.total_pages).toBe(3);
    expect(page1Body.meta.has_next_page).toBe(true);
    expect(page1Res.headers()['x-total-count']).toBe('25');
    expect(page1Res.headers()['link']).toContain('rel="next"');
    await expect(
      page.getByText(/Mostrando\s+1\s+a\s+10\s+de\s+25/),
    ).toBeVisible();

    const page2Promise = page.waitForResponse(res => {
      if (
        !res.url().includes('/api/v1/security/routes') ||
        res.request().method() !== 'GET'
      ) {
        return false;
      }
      const params = new URL(res.url()).searchParams;
      return params.get('page') === '2' && params.get('per_page') === '10';
    });

    await page.getByRole('button', { name: 'Next Page' }).click();
    const page2Res = await page2Promise;
    expect(page2Res.status()).toBe(200);
    const page2Body =
      (await page2Res.json()) as ApiResponseGeneric<RoutesResponse>;
    expect(page2Body.meta.current_page).toBe(2);
    expect(page2Body.meta.has_previous_page).toBe(true);
    expect(page2Res.headers()['link']).toContain('rel="prev"');
    expect(page2Res.headers()['link']).toContain('rel="next"');
    await expect(
      page.getByText(/Mostrando\s+11\s+a\s+20\s+de\s+25/),
    ).toBeVisible();
  });
});

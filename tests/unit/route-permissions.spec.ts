import { describe, expect, it } from 'vitest';

import type { Menu } from '@/core/interfaces/userState.store.interface';
import {
  ALWAYS_ALLOWED_AUTH_ROUTES,
  extractAllowedUris,
  isRouteAuthorized,
  normalizeRoute,
} from '@/core/utils/routePermissions';

const makeMenu = (overrides: Partial<Menu>): Menu => ({
  id: 'menu-1',
  name: 'Menu',
  description: 'Desc',
  active: true,
  show: true,
  icon: 'pi pi-home',
  uri: '#',
  order: 1,
  title: 'Menu',
  parent: null,
  children: [],
  required_auth: true,
  ...overrides,
});

describe('routePermissions', () => {
  it('normalizes routes stripping query, hash, trailing slash and casing', () => {
    expect(normalizeRoute(' /Admin/Role/?page=1#top ')).toBe('/admin/role');
    expect(normalizeRoute('admin/users/')).toBe('/admin/users');
    expect(normalizeRoute('/')).toBe('/');
  });

  it('extracts only navigable leaf URIs recursively', () => {
    const menus: Menu[] = [
      makeMenu({
        uri: '/admin',
        children: [
          makeMenu({ id: 'c1', uri: '/admin/role' }),
          makeMenu({ id: 'c2', uri: '/admin/user-role/' }),
          makeMenu({ id: 'c3', uri: '#' }),
        ],
      }),
      makeMenu({ id: 'm2', uri: '/catalogs/countries' }),
    ];

    const uris = extractAllowedUris(menus);
    expect(Array.from(uris)).toEqual([
      '/admin/role',
      '/admin/user-role',
      '/catalogs/countries',
    ]);
  });

  it('always allows system base routes even without user menus', () => {
    for (const route of ALWAYS_ALLOWED_AUTH_ROUTES) {
      expect(isRouteAuthorized(route, [])).toBe(true);
    }
    expect(isRouteAuthorized('/dashboard', null)).toBe(true);
    expect(isRouteAuthorized('/profile', undefined)).toBe(true);
  });

  it('is fail-closed when menus are empty or route is not in allowed leaf URIs', () => {
    expect(isRouteAuthorized('/admin/role', [])).toBe(false);
    expect(
      isRouteAuthorized('/admin/routes-administration', [
        makeMenu({ uri: '/admin/role' }),
      ]),
    ).toBe(false);
  });

  it('authorizes child routes via parentUri and parameterized dynamic routes', () => {
    const menus = [makeMenu({ uri: '/admin/role' })];

    expect(
      isRouteAuthorized(
        {
          path: '/admin/role/role-maintenance/123',
          hasParams: true,
          parentUri: '/admin/role',
        },
        menus,
      ),
    ).toBe(true);

    expect(
      isRouteAuthorized(
        {
          path: '/admin/role/123',
          hasParams: true,
        },
        menus,
      ),
    ).toBe(true);

    expect(
      isRouteAuthorized(
        {
          path: '/admin/role/extra-unlisted',
          hasParams: false,
        },
        menus,
      ),
    ).toBe(false);
  });
});

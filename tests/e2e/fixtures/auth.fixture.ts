import type { Page } from '@playwright/test';

import type { Menu } from '@/core/interfaces/userState.store.interface';

import {
  buildPaginatedEnvelope,
  buildSuccessEnvelope,
} from '../../contracts/backend-contract.registry';
import {
  installContractMock,
  isRealApiMode,
  type ContractMockHandler,
  type InstallContractMockOptions,
  type RecordedApiRequest,
} from '../helpers/contract-mock';

export const TEST_USER_CREDENTIALS = {
  username: process.env.PLAYWRIGHT_TEST_USER || 'admin@example.com',
  password: process.env.PLAYWRIGHT_TEST_PASSWORD || 'Admin123!',
};

export const createMockJwt = (expOffsetSeconds = 3600): string => {
  const exp = Math.floor(Date.now() / 1000) + expOffsetSeconds;
  const header = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
  ).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: '11111111-1111-4111-8111-111111111111',
      user_name: TEST_USER_CREDENTIALS.username,
      exp,
    }),
  ).toString('base64url');
  return `${header}.${payload}.mock-signature`;
};

export const DEFAULT_ADMIN_MENUS: Menu[] = [
  {
    id: 'menu-admin',
    name: 'Administración',
    description: 'Módulo de administración',
    active: true,
    show: true,
    icon: 'pi pi-shield',
    uri: '#',
    order: 1,
    title: 'Administración',
    parent: null,
    required_auth: true,
    children: [
      {
        id: 'menu-users',
        name: 'Usuarios',
        description: 'Gestión de usuarios y roles',
        active: true,
        show: true,
        icon: 'pi pi-users',
        uri: '/admin/user-role',
        order: 1,
        title: 'Usuarios',
        parent: null,
        children: [],
        required_auth: true,
      },
      {
        id: 'menu-routes',
        name: 'Rutas',
        description: 'Administración de rutas',
        active: true,
        show: true,
        icon: 'pi pi-sitemap',
        uri: '/admin/routes-administration',
        order: 2,
        title: 'Rutas',
        parent: null,
        children: [],
        required_auth: true,
      },
    ],
  },
  {
    id: 'menu-catalogs',
    name: 'Catálogos',
    description: 'Módulo de catálogos',
    active: true,
    show: true,
    icon: 'pi pi-book',
    uri: '#',
    order: 2,
    title: 'Catálogos',
    parent: null,
    required_auth: true,
    children: [
      {
        id: 'menu-prefixes',
        name: 'Prefijos de Documentos',
        description: 'Series y prefijos',
        active: true,
        show: true,
        icon: 'pi pi-hashtag',
        uri: '/catalogs/document-prefixes',
        order: 1,
        title: 'Prefijos de Documentos',
        parent: null,
        children: [],
        required_auth: true,
      },
      {
        id: 'menu-countries',
        name: 'Países',
        description: 'Catálogo de países',
        active: true,
        show: true,
        icon: 'pi pi-globe',
        uri: '/catalogs/countries',
        order: 2,
        title: 'Países',
        parent: null,
        children: [],
        required_auth: true,
      },
    ],
  },
];

export const buildAuthLoginPayload = (token = createMockJwt()) => ({
  id: '11111111-1111-4111-8111-111111111111',
  user_name: TEST_USER_CREDENTIALS.username,
  access_token: token,
  token_type: 'Bearer',
  user: 'Admin Template',
});

export interface SetupAuthenticatedSessionOptions {
  menus?: Menu[];
  handlers?: Record<string, ContractMockHandler>;
  onRequest?: InstallContractMockOptions['onRequest'];
}

export async function setupAuthenticatedSession(
  page: Page,
  options: SetupAuthenticatedSessionOptions = {},
): Promise<{ requests: RecordedApiRequest[] }> {
  const menus = options.menus ?? DEFAULT_ADMIN_MENUS;

  const defaultHandlers: Record<string, ContractMockHandler> = {
    'auth.refreshToken': () => ({
      body: buildSuccessEnvelope(buildAuthLoginPayload()),
    }),
    'auth.login': () => ({
      body: buildSuccessEnvelope(buildAuthLoginPayload()),
    }),
    'auth.logout': () => ({
      body: buildSuccessEnvelope(null),
    }),
    'security.menus': () => ({
      body: buildSuccessEnvelope({
        menus,
        profile_img: null,
      }),
    }),
    'catalogs.countries.list': () => ({
      body: buildPaginatedEnvelope([]),
    }),
    'catalogs.genders.list': () => ({
      body: buildPaginatedEnvelope([]),
    }),
    'catalogs.maritalStatuses.list': () => ({
      body: buildPaginatedEnvelope([]),
    }),
    'profile.documentTypes.list': () => ({
      body: buildPaginatedEnvelope([]),
    }),
    ...options.handlers,
  };

  const mock = await installContractMock(page, {
    handlers: defaultHandlers,
    onRequest: options.onRequest,
  });

  if (isRealApiMode()) {
    await page.goto('/login');
    await page
      .getByLabel('Usuario', { exact: true })
      .fill(TEST_USER_CREDENTIALS.username);
    await page
      .getByLabel('Contraseña', { exact: true })
      .fill(TEST_USER_CREDENTIALS.password);
    await page.getByRole('button', { name: /iniciar sesión/i }).click();
    await page.waitForURL('**/dashboard');
  }

  return mock;
}

import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useAuthStore } from '@/core/store/useAuthStore';
import { httpClient } from '@/core/utils/httpClient';
import adminServices from '@/modules/admin/services/admin.services';

import {
  buildPaginatedEnvelope,
  buildSuccessEnvelope,
  findContractSpec,
  normalizeApiRelativePath,
  validateRequestAgainstContract,
} from './backend-contract.registry';

interface CapturedCall {
  specId: string;
  method: string;
  path: string;
  query: Record<string, unknown>;
  body: unknown;
}

const createAdapter = (
  calls: CapturedCall[],
  responder: (specId: string, config: InternalAxiosRequestConfig) => unknown,
): AxiosAdapter => {
  return async config => {
    const method = (config.method || 'GET').toUpperCase();
    const path = normalizeApiRelativePath(config.url || '');
    const query =
      typeof config.params === 'object' && config.params !== null
        ? (config.params as Record<string, unknown>)
        : {};
    const headersRecord: Record<string, string | undefined> = {};
    if (config.headers) {
      for (const [k, v] of Object.entries(config.headers.toJSON())) {
        if (typeof v === 'string') headersRecord[k.toLowerCase()] = v;
      }
    }

    const spec = findContractSpec(method, path);
    expect(spec, `Missing contract spec for ${method} ${path}`).toBeDefined();

    let parsedBody: unknown = config.data;
    if (typeof parsedBody === 'string') {
      try {
        parsedBody = JSON.parse(parsedBody);
      } catch {
        // ignore
      }
    }

    const failure = validateRequestAgainstContract(spec!, {
      method,
      path,
      query,
      body: parsedBody,
      headers: headersRecord,
    });
    expect(
      failure,
      `Contract failure on ${spec!.id}: ${JSON.stringify(failure)}`,
    ).toBeNull();

    calls.push({ specId: spec!.id, method, path, query, body: parsedBody });

    return {
      data: responder(spec!.id, config),
      status: spec!.successStatus,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    };
  };
};

describe('Admin / IAM API contracts (100% service coverage + P0 regressions)', () => {
  let originalAdapter:
    AxiosAdapter | typeof httpClient.instance.defaults.adapter;
  let calls: CapturedCall[];

  beforeEach(() => {
    originalAdapter = httpClient.instance.defaults.adapter;
    calls = [];
    useAuthStore().setSession({
      id: '11111111-1111-4111-8111-111111111111',
      user_name: 'admin@example.com',
      access_token: 'jwt-admin',
      token_type: 'Bearer',
      user: 'Admin',
    });
  });

  afterEach(() => {
    httpClient.instance.defaults.adapter = originalAdapter;
  });

  it('validates all 30 adminServices endpoints against NestJS contracts', async () => {
    httpClient.instance.defaults.adapter = createAdapter(calls, specId => {
      switch (specId) {
        case 'admin.routes.list':
          return buildPaginatedEnvelope([
            {
              id: 'r-1',
              name: 'Dashboard',
              description: 'Panel',
              active: true,
              show: true,
              id_parent: null,
              icon: 'pi pi-home',
              uri: '/dashboard',
              order: 1,
              title: 'Dashboard',
              parent: null,
              permissions: [],
              required_auth: true,
            },
          ]);
        case 'admin.routes.get':
          return buildSuccessEnvelope({
            id: 'r-1',
            name: 'Dashboard',
            description: 'Panel',
            active: true,
            show: true,
            required_auth: true,
            id_parent: null,
            icon: 'pi pi-home',
            uri: '/dashboard',
            order: 1,
            title: 'Dashboard',
            parent: null,
            permissions: [],
          });
        case 'admin.permissions.list':
        case 'admin.categoryPermissions.list':
        case 'admin.role.list':
        case 'admin.users.list':
        case 'admin.audit.logs':
        case 'admin.providerStorages.list':
        case 'admin.storageFiles.list':
          return buildPaginatedEnvelope([]);
        case 'admin.role.get':
          return buildSuccessEnvelope({
            id: 'role-1',
            name: 'Admin',
            description: 'Admin role',
            id_status: 'st-1',
            code: 'ADMIN',
            permissions: [],
          });
        case 'admin.userRole.get':
          return buildSuccessEnvelope({
            id: 'u-1',
            user_name: 'admin@example.com',
            email: 'admin@example.com',
            is_validated: true,
            id_status: 'st-1',
            role: [],
          });
        case 'admin.providerStorages.get':
          return buildSuccessEnvelope({
            id: 'ps-1',
            name: 'Local',
            code: 'LOCAL',
            description: 'Local disk',
            active: true,
          });
        case 'admin.storageFiles.upload':
          return buildSuccessEnvelope(
            {
              id: 'sf-1',
              filename: 'avatar.png',
              mime_type: 'image/png',
              size: 120,
              path: '/uploads/avatar.png',
              active: true,
              id_provider: 'ps-1',
              id_user: 'u-1',
              created_at: '2026-01-01T00:00:00Z',
            },
            201,
          );
        default:
          return buildSuccessEnvelope(null);
      }
    });

    await adminServices.getAllRoutes({
      page: 1,
      per_page: 10,
      name: 'dash',
      active: true,
      id_parent: 'r-0',
    });
    const allRoutesPaginated =
      await adminServices.getAllRoutesWithOutPaginate();
    expect(Array.isArray(allRoutesPaginated.data)).toBe(true);
    expect(allRoutesPaginated.meta).toEqual({
      current_page: 1,
      per_page: 20,
      total_items: 1,
      total_pages: 1,
      has_next_page: false,
      has_previous_page: false,
    });

    const routePayload = {
      name: 'Rutas',
      uri: '/admin/routes',
      description: 'Administración de rutas',
      order: 1,
      icon: 'pi pi-sitemap',
      child_route: false,
      show: true,
      title: 'Rutas',
      active: true,
      permissions_id: [],
      id_parent: null,
      required_auth: true,
    };
    await adminServices.addRoute(routePayload);
    await adminServices.editRoute('r-1', routePayload);
    await adminServices.toggleRoute('r-1');
    const routeById = await adminServices.getRoute('r-1');
    expect(routeById.data.required_auth).toBe(true);

    const permissionsRes = await adminServices.getPermissions({
      page: 1,
      per_page: 10,
      name: 'listar',
      active: true,
      category_permission_id: 'cat-1',
    });
    expect(permissionsRes.data).toEqual([]);
    expect(permissionsRes.meta).toEqual({
      current_page: 1,
      per_page: 20,
      total_items: 0,
      total_pages: 0,
      has_next_page: false,
      has_previous_page: false,
    });
    await adminServices.postPermission({
      name: 'listar-rutas',
      description: 'Listar rutas',
      id_category_permissions: 'cat-1',
      active: true,
    });
    await adminServices.putPermission('p-1', {
      name: 'listar-rutas',
      description: 'Listar rutas',
      id_category_permissions: 'cat-1',
      active: true,
    });
    await adminServices.togglePermission('p-1');

    await adminServices.getCategoryPermissions({
      page: 1,
      per_page: 10,
      name: 'IAM',
      active: true,
    });
    await adminServices.postCategoryPermission({
      name: 'IAM',
      description: 'Seguridad IAM',
      active: true,
    });
    await adminServices.putCategoryPermission('cat-1', {
      name: 'IAM',
      description: 'Seguridad IAM',
      active: true,
    });
    await adminServices.toggleCategoryPermission('cat-1');

    await adminServices.getRole({
      page: 1,
      per_page: 10,
      name: 'Admin',
      id_status: 'st-1',
    });
    await adminServices.postRole({
      name: 'Admin',
      description: 'Administrador',
      id_status: 'st-1',
      code: 'ADMIN',
      permissions_id: ['p-1'],
    });
    await adminServices.putRole('role-1', {
      name: 'Admin',
      description: 'Administrador',
      id_status: 'st-1',
      code: 'ADMIN',
      permissions_id: ['p-1'],
    });
    await adminServices.toggleRole('role-1');
    await adminServices.getRol('role-1');

    await adminServices.getUsers({
      page: 1,
      per_page: 10,
      name: 'ana',
      email: 'ana@example.com',
      id_status: 'st-1',
    });
    await adminServices.getUserRoleById('u-1');
    await adminServices.putUserRole('u-1', { id_role: ['role-1'] });

    await adminServices.getAuditLogs({
      page: 1,
      per_page: 10,
      action: 'LOGIN_SUCCESS',
    });
    await adminServices.getProviderStorages({
      page: 1,
      per_page: 10,
      filter: 'LOCAL',
    });
    await adminServices.getProviderStorageById('ps-1');
    await adminServices.postProviderStorage({
      name: 'Local',
      code: 'LOCAL',
      description: 'Local disk',
      active: true,
    });
    await adminServices.putProviderStorage('ps-1', {
      name: 'Local',
      code: 'LOCAL',
      description: 'Local disk',
      active: true,
    });
    await adminServices.deleteProviderStorage('ps-1');
    await adminServices.getStorageFiles({
      page: 1,
      per_page: 10,
      id_provider: 'ps-1',
    });
    await adminServices.uploadStorageFile(
      new File(['png'], 'avatar.png', { type: 'image/png' }),
      { provider_code: 'LOCAL', folder: 'avatars' },
    );

    expect(calls).toHaveLength(30);
  });

  it('P0 regression: identity/users rejects filter_name and accepts name', () => {
    const spec = findContractSpec('GET', 'identity/users')!;
    expect(
      validateRequestAgainstContract(spec, {
        method: 'GET',
        path: 'identity/users',
        query: { page: 1, per_page: 10, filter_name: 'ana' },
        headers: { authorization: 'Bearer tok' },
      }),
    ).toMatchObject({
      statusCode: 400,
      message: ['property filter_name should not exist'],
    });

    expect(
      validateRequestAgainstContract(spec, {
        method: 'GET',
        path: 'identity/users',
        query: { page: 1, per_page: 10, name: 'ana' },
        headers: { authorization: 'Bearer tok' },
      }),
    ).toBeNull();
  });

  it('P0/P1 regression: security/routes forbids show/required_auth and permissions uses category_permission_id', () => {
    const routesSpec = findContractSpec('GET', 'security/routes')!;
    expect(
      validateRequestAgainstContract(routesSpec, {
        method: 'GET',
        path: 'security/routes',
        query: { page: 1, show: true, required_auth: true },
        headers: { authorization: 'Bearer tok' },
      }),
    ).toMatchObject({
      statusCode: 400,
      message: [
        'property show should not exist',
        'property required_auth should not exist',
      ],
    });

    const permsSpec = findContractSpec('GET', 'security/permissions')!;
    expect(
      validateRequestAgainstContract(permsSpec, {
        method: 'GET',
        path: 'security/permissions',
        query: { id_category_permissions: 'cat-1' },
        headers: { authorization: 'Bearer tok' },
      }),
    ).toMatchObject({
      statusCode: 400,
      message: ['property id_category_permissions should not exist'],
    });
  });
});

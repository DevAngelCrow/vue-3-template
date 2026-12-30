import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import authServices from '@/core/services/auth.services';
import { useAuthStore } from '@/core/store/useAuthStore';
import { httpClient } from '@/core/utils/httpClient';
import adminServices from '@/modules/admin/services/admin.services';
import templateServices from '@/modules/admin/services/template.services';
import catalogServices from '@/modules/catalogs/Services/catalog.services';

import {
  buildCursorPaginatedEnvelope,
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
  headers: Record<string, string | undefined>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const createAdapter = (
  calls: CapturedCall[],
  responder: (
    specId: string,
    call: CapturedCall,
    config: InternalAxiosRequestConfig,
  ) => unknown,
): AxiosAdapter => {
  return async config => {
    const method = (config.method || 'GET').toUpperCase();
    const rawUrl = config.url || '';
    const [pathPart, queryPart] = rawUrl.split('?');
    const path = normalizeApiRelativePath(pathPart || '');
    const urlQuery: Record<string, unknown> = {};
    if (queryPart) {
      for (const [k, v] of new URLSearchParams(queryPart).entries()) {
        urlQuery[k] = v;
      }
    }
    const query: Record<string, unknown> = {
      ...urlQuery,
      ...(typeof config.params === 'object' && config.params !== null
        ? config.params
        : {}),
    };

    const headers: Record<string, string | undefined> = {};
    if (config.headers) {
      for (const [k, v] of Object.entries(config.headers.toJSON())) {
        if (typeof v === 'string') {
          headers[k.toLowerCase()] = v;
        }
      }
    }

    const spec = findContractSpec(method, path);
    expect(spec, `Missing contract spec for ${method} ${path}`).toBeDefined();

    let parsedBody: unknown = config.data;
    if (typeof parsedBody === 'string') {
      try {
        parsedBody = JSON.parse(parsedBody);
      } catch {
        // leave raw string
      }
    }

    const failure = validateRequestAgainstContract(spec!, {
      method,
      path,
      query,
      body: parsedBody,
      headers,
    });
    expect(
      failure,
      `Contract failure on ${spec!.id}: ${JSON.stringify(failure)}`,
    ).toBeNull();

    const captured: CapturedCall = {
      specId: spec!.id,
      method,
      path,
      query,
      body: parsedBody,
      headers,
    };
    calls.push(captured);

    return {
      data: responder(spec!.id, captured, config),
      status: spec!.successStatus,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    };
  };
};

describe('Pagination, Cursor, Idempotency-Key & Strict Contract Matrix', () => {
  let originalAdapter:
    AxiosAdapter | typeof httpClient.instance.defaults.adapter;
  let calls: CapturedCall[];

  beforeEach(() => {
    originalAdapter = httpClient.instance.defaults.adapter;
    calls = [];
    useAuthStore().setSession({
      id: '11111111-1111-4111-8111-111111111111',
      user_name: 'admin@example.com',
      access_token: 'jwt-contract-token',
      token_type: 'Bearer',
      user: 'Admin',
    });
  });

  afterEach(() => {
    httpClient.instance.defaults.adapter = originalAdapter;
  });

  it('validates multi-page offset pagination meta invariants across catalogs, admin, and audit services', async () => {
    httpClient.instance.defaults.adapter = createAdapter(
      calls,
      (_specId, call) => {
        const page = Number(call.query['page'] ?? 1);
        const perPage = Number(call.query['per_page'] ?? 10);
        const total = 25;
        const start = (page - 1) * perPage;
        const count = Math.max(0, Math.min(perPage, total - start));
        const items = Array.from({ length: count }, (_, idx) => ({
          id: `item-${start + idx + 1}`,
          name: `Item ${start + idx + 1}`,
        }));
        return buildPaginatedEnvelope(items, {
          page,
          per_page: perPage,
          total_items: total,
        });
      },
    );

    const countriesP1 = await catalogServices.getAllCountries({
      page: 1,
      per_page: 10,
    });
    expect(countriesP1.data).toHaveLength(10);
    expect(countriesP1.meta).toEqual({
      current_page: 1,
      per_page: 10,
      total_items: 25,
      total_pages: 3,
      has_next_page: true,
      has_previous_page: false,
    });

    const routesP2 = await adminServices.getAllRoutes({
      page: 2,
      per_page: 10,
    });
    expect(routesP2.data).toHaveLength(10);
    expect(routesP2.meta).toEqual({
      current_page: 2,
      per_page: 10,
      total_items: 25,
      total_pages: 3,
      has_next_page: true,
      has_previous_page: true,
    });

    const usersP3 = await adminServices.getUsers({
      page: 3,
      per_page: 10,
      name: 'admin',
    });
    expect(usersP3.data).toHaveLength(5);
    expect(usersP3.meta).toEqual({
      current_page: 3,
      per_page: 10,
      total_items: 25,
      total_pages: 3,
      has_next_page: false,
      has_previous_page: true,
    });

    const catStatuses = await catalogServices.getAllCategoryStatuses({
      page: 1,
      per_page: 10,
    });
    const roles = await adminServices.getRole({ page: 1, per_page: 10 });
    const auditLogs = await adminServices.getAuditLogs({
      page: 1,
      per_page: 10,
    });

    expect(catStatuses.meta.total_pages).toBe(3);
    expect(roles.meta.total_pages).toBe(3);
    expect(auditLogs.meta.total_pages).toBe(3);
  });

  it('chains multi-page cursor pagination on geographic-divisions/cursor without overlapping pages', async () => {
    httpClient.instance.defaults.adapter = createAdapter(
      calls,
      (_specId, call) => {
        const limit = Number(call.query['limit'] ?? 10);
        const cursor = call.query['cursor'];
        if (!cursor) {
          return buildCursorPaginatedEnvelope(
            [
              { id: 'gd-1', name: 'San Salvador' },
              { id: 'gd-2', name: 'La Libertad' },
            ],
            'cursor-page-2',
            200,
            'Datos obtenidos correctamente',
            limit,
          );
        }
        return buildCursorPaginatedEnvelope(
          [{ id: 'gd-3', name: 'Santa Ana' }],
          null,
          200,
          'Datos obtenidos correctamente',
          limit,
        );
      },
    );

    const page1 = await catalogServices.getAllGeographicDivisionsCursor({
      limit: 2,
    });
    expect(page1.data).toHaveLength(2);
    expect(page1.meta).toEqual({
      next_cursor: 'cursor-page-2',
      limit: 2,
      has_next_page: true,
    });

    const page2 = await catalogServices.getAllGeographicDivisionsCursor({
      limit: 2,
      cursor: page1.meta.next_cursor!,
    });
    expect(page2.data).toHaveLength(1);
    expect(page2.meta).toEqual({
      next_cursor: null,
      limit: 2,
      has_next_page: false,
    });

    const p1Ids = new Set(page1.data.map(item => item.id));
    for (const item of page2.data) {
      expect(p1Ids.has(item.id)).toBe(false);
    }
  });

  it('injects UUID Idempotency-Key on JSON POST/PUT mutations and omits it on auth/* and FormData uploads', async () => {
    httpClient.instance.defaults.adapter = createAdapter(calls, specId => {
      if (specId === 'auth.login') {
        return buildSuccessEnvelope({
          id: 'u-1',
          user_name: 'admin@example.com',
          access_token: 'tok-1',
          token_type: 'Bearer',
          user: 'Admin',
        });
      }
      return buildSuccessEnvelope(null);
    });

    await catalogServices.postCategoryStatus({
      name: 'Estados QA',
      code: 'QA',
      description: 'Categoría QA',
      active: true,
    });
    await adminServices.putCategoryPermission('cat-1', {
      name: 'IAM',
      description: 'Permisos IAM',
      active: true,
    });
    await templateServices.updateTemplate('tpl-1', {
      html_content: '<p>Hola</p>',
      change_note: 'v1',
    });

    await authServices.login({
      user_name: 'admin@example.com',
      password: 'Password1!',
    });
    await authServices.logout();
    await adminServices.uploadStorageFile(
      new File(['png'], 'asset.png', { type: 'image/png' }),
      { provider_code: 'LOCAL', folder: 'templates' },
    );

    const jsonMutationSpecs = [
      'catalogs.categoriesStatus.create',
      'admin.categoryPermissions.update',
      'admin.templates.update',
    ];
    for (const specId of jsonMutationSpecs) {
      const call = calls.find(c => c.specId === specId);
      expect(call?.headers['idempotency-key']).toMatch(UUID_REGEX);
    }

    const excludedSpecs = [
      'auth.login',
      'auth.logout',
      'admin.storageFiles.upload',
    ];
    for (const specId of excludedSpecs) {
      const call = calls.find(c => c.specId === specId);
      expect(call?.headers['idempotency-key']).toBeUndefined();
    }

    // Registry strictly rejects missing Idempotency-Key when required
    const createCountrySpec = findContractSpec('POST', 'catalogs/countries')!;
    expect(
      validateRequestAgainstContract(createCountrySpec, {
        method: 'POST',
        path: 'catalogs/countries',
        query: {},
        body: {
          name: 'Belice',
          abbreviation: 'BLZ',
          code: '501',
          iso2: 'BZ',
          phone_code: '501',
        },
        headers: { authorization: 'Bearer tok' },
      }),
    ).toMatchObject({
      statusCode: 400,
      message: ['Missing required Idempotency-Key header'],
    });
  });

  it('rejects unknown fields across strict forbidNonWhitelisted contracts and validates version/session chains', async () => {
    const strictTargets = [
      {
        method: 'POST' as const,
        path: 'catalogs/countries',
        body: {
          name: 'El Salvador',
          abbreviation: 'SLV',
          code: '503',
          iso2: 'SV',
          phone_code: '503',
          active: true,
          unexpected_field: true,
        },
      },
      {
        method: 'POST' as const,
        path: 'catalogs/categories-status',
        body: {
          name: 'General',
          code: 'GEN',
          description: 'Estados generales',
          active: true,
          unexpected_field: 'boom',
        },
      },
      {
        method: 'POST' as const,
        path: 'security/category-permissions',
        body: {
          name: 'Seguridad',
          description: 'Desc',
          active: true,
          unexpected_field: 123,
        },
      },
    ];

    for (const target of strictTargets) {
      const spec = findContractSpec(target.method, target.path)!;
      expect(
        validateRequestAgainstContract(spec, {
          method: target.method,
          path: target.path,
          query: {},
          body: target.body,
          headers: {
            authorization: 'Bearer tok',
            'idempotency-key': '11111111-1111-4111-8111-111111111111',
          },
        }),
      ).toMatchObject({
        statusCode: 400,
        message: ['property unexpected_field should not exist'],
      });
    }

    // Validate chained template versions lifecycle + auth sessions lifecycle
    httpClient.instance.defaults.adapter = createAdapter(calls, specId => {
      switch (specId) {
        case 'admin.templates.versions':
          return buildPaginatedEnvelope(
            [
              {
                id: 'ver-1',
                id_template: 'tpl-docs-1',
                version_number: 1,
                subject: null,
                html_content: '<p>v1</p>',
                design_json: null,
                change_note: 'v1',
                created_by: 'admin',
                created_at: '2026-12-10T10:00:00Z',
              },
            ],
            { page: 1, per_page: 5, total_items: 1 },
          );
        case 'auth.getSessions':
          return buildSuccessEnvelope([
            {
              id: 'sess-1',
              created_at: '2026-12-10T10:00:00Z',
              last_used_at: null,
              expired_at: '2026-12-17T10:00:00Z',
              ip_address: '127.0.0.1',
              user_agent: 'Vitest',
              device_name: 'Desktop',
            },
          ]);
        default:
          return buildSuccessEnvelope(null);
      }
    });

    await templateServices.updateTemplate('tpl-docs-1', {
      html_content: '<p>v1</p>',
      change_note: 'v1',
    });
    const versions = await templateServices.getTemplateVersions('tpl-docs-1', {
      page: 1,
      per_page: 5,
    });
    expect(versions.data).toHaveLength(1);
    expect(versions.meta.total_items).toBe(1);
    await templateServices.rollbackTemplateVersion('tpl-docs-1', 'ver-1', {
      change_note: 'rollback to v1',
    });
    await templateServices.restoreTemplateDefault('tpl-docs-1');

    const sessions = await authServices.getSessions();
    expect(sessions.data).toHaveLength(1);
    await authServices.revokeSession('sess-1');
    await authServices.logout();

    expect(calls.map(c => c.specId)).toEqual([
      'admin.templates.update',
      'admin.templates.versions',
      'admin.templates.rollback',
      'admin.templates.restoreDefault',
      'auth.getSessions',
      'auth.revokeSession',
      'auth.logout',
    ]);
  });
});

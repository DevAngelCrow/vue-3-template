import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useAuthStore } from '@/core/store/useAuthStore';
import { httpClient } from '@/core/utils/httpClient';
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

const samplePrefix = {
  id: 'dp-1',
  code: 'DOCUMENT',
  prefix: 'DOC',
  name: 'Documentos',
  description: 'Serie general',
  entity_target: 'ctl_document_prefix',
  current_year: 2026,
  current_value: 1,
  padding: 4,
  reset_yearly: true,
  separator: '-',
  next_preview: 'DOC-2026-0002',
  active: true,
};

describe('Catalogs API contracts (100% service coverage + P0/P2 regressions)', () => {
  let originalAdapter:
    AxiosAdapter | typeof httpClient.instance.defaults.adapter;
  let calls: CapturedCall[];

  beforeEach(() => {
    originalAdapter = httpClient.instance.defaults.adapter;
    calls = [];
    useAuthStore().setSession({
      id: '11111111-1111-4111-8111-111111111111',
      user_name: 'admin@example.com',
      access_token: 'jwt-catalogs',
      token_type: 'Bearer',
      user: 'Admin',
    });
  });

  afterEach(() => {
    httpClient.instance.defaults.adapter = originalAdapter;
  });

  it('validates all 33 catalogServices endpoints against NestJS contracts', async () => {
    httpClient.instance.defaults.adapter = createAdapter(calls, specId => {
      switch (specId) {
        case 'catalogs.countries.list':
        case 'catalogs.globalStatuses.list':
        case 'catalogs.categoriesStatus.list':
        case 'profile.documentTypes.list':
        case 'catalogs.genders.list':
        case 'catalogs.geoDivisionTypes.list':
        case 'catalogs.geoDivisions.list':
          return buildPaginatedEnvelope([]);
        case 'catalogs.geoDivisions.cursor':
          return buildCursorPaginatedEnvelope([], 'cursor-next-1');
        case 'catalogs.geoDivisionTypes.get':
          return buildSuccessEnvelope({
            id: 'gdt-1',
            name: 'Departamento',
            level: 1,
            id_country: 'c-1',
            active: true,
          });
        case 'catalogs.geoDivisions.get':
          return buildSuccessEnvelope({
            id: 'gd-1',
            name: 'San Salvador',
            description: 'Capital',
            id_country: 'c-1',
            id_type: 'gdt-1',
            active: true,
          });
        case 'catalogs.documentPrefixes.list':
          return buildSuccessEnvelope([samplePrefix]);
        case 'catalogs.documentPrefixes.getByCode':
        case 'catalogs.documentPrefixes.create':
        case 'catalogs.documentPrefixes.update':
        case 'catalogs.documentPrefixes.toggleStatus':
          return buildSuccessEnvelope(
            samplePrefix,
            specId === 'catalogs.documentPrefixes.create' ? 201 : 200,
          );
        default:
          return buildSuccessEnvelope(null);
      }
    });

    const countriesRes = await catalogServices.getAllCountries({
      page: 1,
      per_page: 10,
      filter_name: 'El',
      status: true,
    });
    expect(countriesRes.data).toEqual([]);
    expect(countriesRes.meta).toEqual({
      current_page: 1,
      per_page: 20,
      total_items: 0,
      total_pages: 0,
      has_next_page: false,
      has_previous_page: false,
    });
    await catalogServices.createCountries({
      name: 'El Salvador',
      abbreviation: 'SLV',
      code: 'SV',
      iso2: 'SV',
      phone_code: '503',
      phone_mask: '9999-9999',
      active: true,
    });
    await catalogServices.updateCountries('c-1', {
      name: 'El Salvador',
      abbreviation: 'SLV',
      code: 'SV',
      iso2: 'SV',
      phone_code: '503',
      phone_mask: '9999-9999',
      active: true,
    });
    await catalogServices.changeStatusCountry('c-1');

    await catalogServices.getGlobalStatus({
      page: 1,
      per_page: 10,
      filter_name: 'Act',
      status: true,
      id_category: 'cs-1',
    });
    await catalogServices.postGlobalStatus({
      code: 'AC',
      name: 'Activo',
      description: 'Registro activo',
      state_color: '#10b981',
      text_color: '#ffffff',
      id_category_status: 'cs-1',
      active: true,
    });
    await catalogServices.putGlobalStatus('gs-1', {
      code: 'AC',
      name: 'Activo',
      description: 'Registro activo',
      state_color: '#10b981',
      text_color: '#ffffff',
      id_category_status: 'cs-1',
      active: true,
    });
    await catalogServices.toggleGlobalStatus('gs-1');

    await catalogServices.getAllCategoryStatuses({
      page: 1,
      per_page: 10,
      filter_name: 'Gen',
      status: true,
    });
    await catalogServices.postCategoryStatus({
      name: 'General',
      code: 'GEN',
      description: 'Estados generales',
      active: true,
    });
    await catalogServices.putCategoryStatus('cs-1', {
      name: 'General',
      code: 'GEN',
      description: 'Estados generales',
      active: true,
    });
    await catalogServices.patchCategoryStatus('cs-1');

    await catalogServices.getDocumentTypes({
      page: 1,
      per_page: 10,
      filter_name: 'DUI',
      status: true,
    });
    await catalogServices.postDocumentType({
      name: 'DUI',
      description: 'Documento único',
      mask: '99999999-9',
      active: true,
    });
    await catalogServices.putDocumentType('dt-1', {
      name: 'DUI',
      description: 'Documento único',
      mask: '99999999-9',
      active: true,
    });
    await catalogServices.toggleDocumentType('dt-1');

    await catalogServices.getGenders({ page: 1, per_page: 10 });

    await catalogServices.getAllGeographicDivisionTypes({
      page: 1,
      per_page: 10,
      filter: 'Dep',
      active: true,
      id_country: 'c-1',
    });
    await catalogServices.getGeographicDivisionTypeById('gdt-1');
    await catalogServices.postGeographicDivisionType({
      name: 'Departamento',
      level: 1,
      id_country: 'c-1',
      active: true,
    });
    await catalogServices.putGeographicDivisionType('gdt-1', {
      name: 'Departamento',
      level: 1,
      id_country: 'c-1',
      active: true,
    });
    await catalogServices.patchGeographicDivisionType('gdt-1');

    await catalogServices.getAllGeographicDivisions({
      page: 1,
      per_page: 10,
      filter: 'San',
      active: true,
      id_country: 'c-1',
      id_type: 'gdt-1',
    });
    const cursorRes = await catalogServices.getAllGeographicDivisionsCursor({
      limit: 50,
      active: true,
      id_country: 'c-1',
    });
    expect(cursorRes.data).toEqual([]);
    expect(cursorRes.meta).toEqual({
      next_cursor: 'cursor-next-1',
      limit: 20,
      has_next_page: true,
    });

    await catalogServices.getGeographicDivisionById('gd-1');
    await catalogServices.postGeographicDivision({
      name: 'San Salvador',
      description: 'Capital',
      id_country: 'c-1',
      id_type: 'gdt-1',
      id_parent: null,
      active: true,
    });
    await catalogServices.putGeographicDivision('gd-1', {
      name: 'San Salvador',
      description: 'Capital',
      id_country: 'c-1',
      id_type: 'gdt-1',
      id_parent: null,
      active: true,
    });
    await catalogServices.patchGeographicDivision('gd-1');

    const prefixes = await catalogServices.getDocumentPrefixes();
    expect(prefixes).toHaveLength(1);
    await catalogServices.getDocumentPrefixByCode('DOCUMENT');
    await catalogServices.postDocumentPrefix({
      code: 'DOCUMENT',
      prefix: 'DOC',
      name: 'Documentos',
      description: 'Serie general',
      entity_target: 'ctl_document_prefix',
      padding: 4,
      reset_yearly: true,
      separator: '-',
      current_value: 0,
      active: true,
    });
    await catalogServices.putDocumentPrefix('dp-1', {
      prefix: 'DOCX',
      name: 'Documentos Editado',
      description: 'Serie editada',
      entity_target: 'ctl_document_prefix',
      padding: 4,
      reset_yearly: true,
      separator: '-',
      current_value: 1,
      active: true,
    });
    await catalogServices.patchDocumentPrefix('dp-1');

    expect(calls).toHaveLength(33);
  });

  it('P0 regression: PUT catalogs/document-prefixes/:id strictly forbids code and id in body', () => {
    const spec = findContractSpec('PUT', 'catalogs/document-prefixes/dp-1')!;
    expect(
      validateRequestAgainstContract(spec, {
        method: 'PUT',
        path: 'catalogs/document-prefixes/dp-1',
        query: {},
        body: {
          code: 'DOCUMENT',
          prefix: 'DOC',
          name: 'Documentos',
        },
        headers: {
          authorization: 'Bearer tok',
          'idempotency-key': '11111111-1111-4111-8111-111111111111',
        },
      }),
    ).toMatchObject({
      statusCode: 400,
      message: ['property code should not exist'],
    });
  });
});

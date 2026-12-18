import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useAuthStore } from '@/core/store/useAuthStore';
import { httpClient } from '@/core/utils/httpClient';
import templateServices from '@/modules/admin/services/template.services';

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

const sampleTemplate = {
  id: 'tpl-1',
  id_category: 'cat-email',
  category_code: 'EMAIL',
  category_name: 'Correos Electrónicos',
  editor_type: 'VISUAL_EMAIL',
  code: 'VERIFY_EMAIL',
  name: 'Verificación de correo',
  description: 'Correo de verificación',
  subject: 'Verifica tu cuenta {{USER_NAME}}',
  html_content: null,
  design_json: null,
  default_html:
    '<p>Hola {{USER_NAME}} <a href="{{VERIFICATION_URL}}">Verificar</a></p>',
  required_variables: ['USER_NAME', 'VERIFICATION_URL'],
  optional_variables: ['APP_NAME'],
  is_system: true,
  is_customized: false,
  current_version: 0,
  active: true,
  created_at: '2026-12-06T00:00:00.000Z',
  updated_at: null,
};

describe('Templates & TemplateCategories API contracts (100% coverage)', () => {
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

  it('valida los 12 endpoints de templateServices frente a NestJS', async () => {
    httpClient.instance.defaults.adapter = createAdapter(calls, specId => {
      switch (specId) {
        case 'admin.templates.list':
          return buildPaginatedEnvelope([sampleTemplate]);
        case 'admin.templates.versions':
          return buildPaginatedEnvelope([]);
        case 'admin.templates.testEmail':
          return buildSuccessEnvelope(null);
        case 'admin.templateCategories.list':
          return buildSuccessEnvelope([
            {
              id: 'cat-email',
              code: 'EMAIL',
              name: 'Correos Electrónicos',
              description: null,
              editor_type: 'VISUAL_EMAIL',
              active: true,
            },
          ]);
        case 'admin.templateCategories.create':
        case 'admin.templateCategories.update':
          return buildSuccessEnvelope({
            id: 'cat-email',
            code: 'EMAIL',
            name: 'Correos Electrónicos',
            description: null,
            editor_type: 'VISUAL_EMAIL',
            active: true,
          });
        default:
          return buildSuccessEnvelope(sampleTemplate);
      }
    });

    const templatesRes = await templateServices.getTemplates({
      page: 1,
      per_page: 10,
      filter_name: 'VERIFY',
      category_code: 'EMAIL',
      is_customized: false,
      status: true,
    });
    expect(templatesRes.data).toHaveLength(1);
    expect(templatesRes.meta.total_pages).toBe(1);
    const detail = await templateServices.getTemplateById('tpl-1');
    expect(detail.data.default_html).toContain('VERIFICATION_URL');

    await templateServices.createTemplate({
      id_category: 'cat-email',
      code: 'WELCOME_EMAIL',
      name: 'Correo de bienvenida',
      subject: 'Bienvenido',
      html_content: '<p>Hola {{USER_NAME}}</p>',
      required_variables: ['USER_NAME'],
    });
    await templateServices.updateTemplate('tpl-1', {
      name: 'Verificación',
      subject: 'Verifica tu cuenta',
      html_content:
        '<p>Hola {{USER_NAME}} <a href="{{VERIFICATION_URL}}">Ir</a></p>',
      change_note: 'Ajuste v1',
    });
    await templateServices.restoreTemplateDefault('tpl-1');
    const versionsRes = await templateServices.getTemplateVersions('tpl-1', {
      page: 1,
      per_page: 5,
    });
    expect(versionsRes.data).toEqual([]);
    expect(versionsRes.meta.total_pages).toBe(0);
    expect(versionsRes.meta.has_next_page).toBe(false);
    await templateServices.rollbackTemplateVersion('tpl-1', 'ver-1', {
      change_note: 'Rollback',
    });
    await templateServices.toggleTemplateStatus('tpl-1');
    await templateServices.sendTestTemplateEmail('tpl-1', {
      to_email: 'qa@example.com',
      subject: 'Test',
      html_content: '<p>Test</p>',
    });

    await templateServices.getTemplateCategories({ status: true });
    await templateServices.createTemplateCategory({
      code: 'SMS',
      name: 'Notificaciones SMS',
      editor_type: 'HTML_CODE',
    });
    await templateServices.updateTemplateCategory('cat-email', {
      name: 'Correos Transaccionales',
      description: 'Plantillas de email',
      active: true,
    });

    expect(calls).toHaveLength(12);
  });

  it('rechaza propiedades prohibidas por forbidNonWhitelisted en PUT templates y template-categories', () => {
    const updateTemplateSpec = findContractSpec('PUT', 'templates/tpl-1')!;
    expect(
      validateRequestAgainstContract(updateTemplateSpec, {
        method: 'PUT',
        path: 'templates/tpl-1',
        query: {},
        body: {
          code: 'VERIFY_EMAIL',
          id_category: 'cat-email',
          html_content: '<p>Hola</p>',
        },
        headers: {
          authorization: 'Bearer tok',
          'idempotency-key': 'idem-1',
        },
      }),
    ).toMatchObject({
      statusCode: 400,
      message: [
        'property id_category should not exist',
        'property code should not exist',
      ],
    });

    const updateCatSpec = findContractSpec(
      'PUT',
      'template-categories/cat-email',
    )!;
    expect(
      validateRequestAgainstContract(updateCatSpec, {
        method: 'PUT',
        path: 'template-categories/cat-email',
        query: {},
        body: {
          code: 'EMAIL',
          editor_type: 'VISUAL_EMAIL',
          name: 'Correos',
        },
        headers: {
          authorization: 'Bearer tok',
          'idempotency-key': 'idem-2',
        },
      }),
    ).toMatchObject({
      statusCode: 400,
      message: [
        'property code should not exist',
        'property editor_type should not exist',
      ],
    });
  });
});

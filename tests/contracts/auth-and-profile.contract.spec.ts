import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import authServices from '@/core/services/auth.services';
import { useAuthStore } from '@/core/store/useAuthStore';
import { httpClient } from '@/core/utils/httpClient';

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

const createContractValidatingAdapter = (
  calls: CapturedCall[],
  responder: (specId: string, config: InternalAxiosRequestConfig) => unknown,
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

    const headersRecord: Record<string, string | undefined> = {};
    if (config.headers) {
      for (const [k, v] of Object.entries(config.headers.toJSON())) {
        if (typeof v === 'string') {
          headersRecord[k.toLowerCase()] = v;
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
      headers: headersRecord,
    });
    expect(
      failure,
      `Contract validation failed for ${spec!.id}: ${JSON.stringify(failure)}`,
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

describe('Auth & Profile API contracts (100% service coverage)', () => {
  let originalAdapter:
    AxiosAdapter | typeof httpClient.instance.defaults.adapter;
  let calls: CapturedCall[];

  beforeEach(() => {
    originalAdapter = httpClient.instance.defaults.adapter;
    calls = [];
    const auth = useAuthStore();
    auth.setSession({
      id: '11111111-1111-4111-8111-111111111111',
      user_name: 'admin@example.com',
      access_token: 'jwt-valid-token',
      token_type: 'Bearer',
      user: 'Admin',
    });
  });

  afterEach(() => {
    httpClient.instance.defaults.adapter = originalAdapter;
  });

  it('validates every endpoint in authServices against backend contracts', async () => {
    httpClient.instance.defaults.adapter = createContractValidatingAdapter(
      calls,
      specId => {
        switch (specId) {
          case 'catalogs.maritalStatuses.list':
            return buildPaginatedEnvelope([
              { id: 'ms-1', name: 'Soltero', description: 'Estado civil' },
            ]);
          case 'catalogs.genders.list':
            return buildPaginatedEnvelope([{ id: 'g-1', name: 'Femenino' }]);
          case 'catalogs.countries.list':
            return buildPaginatedEnvelope([
              {
                id: 'c-1',
                name: 'El Salvador',
                abbreviation: 'SLV',
                code: 'SV',
                iso2: 'SV',
                phone_code: '503',
                active: true,
              },
            ]);
          case 'catalogs.countries.public':
            return buildSuccessEnvelope([
              {
                id: 'c-1',
                name: 'El Salvador',
                abbreviation: 'SLV',
                code: 'SV',
                iso2: 'SV',
                phone_code: '503',
                active: true,
              },
            ]);
          case 'catalogs.geoDivisions.public':
            return buildSuccessEnvelope([]);
          case 'catalogs.geoDivisions.list':
            return buildPaginatedEnvelope([]);
          case 'catalogs.geoDivisionTypes.list':
            return buildPaginatedEnvelope([]);
          case 'profile.documentTypes.list':
            return buildPaginatedEnvelope([]);
          case 'auth.login':
            return buildSuccessEnvelope({
              id: 'u-1',
              user_name: 'admin@example.com',
              access_token: 'token-123',
              token_type: 'Bearer',
              user: 'Admin',
            });
          case 'security.menus':
            return buildSuccessEnvelope({ menus: [], profile_img: null });
          case 'profile.detail':
            return buildSuccessEnvelope({
              email: 'admin@example.com',
              user_name: 'admin@example.com',
              first_name: 'Ana',
              middle_name: null,
              last_name: 'López',
              id_marital_status: null,
              birth_date: '1995-05-05',
              nationalities: null,
              id_gender: null,
              phone_number: '77778888',
              id_status: 'st-1',
              document_type: null,
              document: null,
              country: null,
              geographic_division_type: null,
              geographic_division: null,
              street: null,
              street_number: null,
              house_number: null,
              neighborhood: null,
              block: null,
              pathway: null,
              current: null,
              id_profile: 'p-1',
              id_people: 'pe-1',
              id_address: null,
              profile_img: null,
            });
          case 'auth.getSessions':
            return buildSuccessEnvelope([
              {
                id: 'sess-1',
                created_at: '2026-01-01T00:00:00Z',
                last_used_at: null,
                expired_at: '2026-01-08T00:00:00Z',
                ip_address: '127.0.0.1',
                user_agent: 'Vitest',
                device_name: 'Desktop',
              },
            ]);
          default:
            return buildSuccessEnvelope(null);
        }
      },
    );

    await authServices.getMaritalStatus();
    const gendersRes = await authServices.getGenders();
    expect(gendersRes.data).toHaveLength(1);
    expect(gendersRes.meta).toEqual({
      current_page: 1,
      per_page: 20,
      total_items: 1,
      total_pages: 1,
      has_next_page: false,
      has_previous_page: false,
    });
    await authServices.getCountriesNationalities();
    await authServices.getPublicCountries();
    await authServices.getPublicGeographicDivisions({
      id_country: 'c-1',
      level: 1,
    });
    await authServices.getDocumentTypes();

    const signUpForm = new FormData();
    signUpForm.append('email', 'new@example.com');
    signUpForm.append('password', 'Abcd123!');
    await authServices.signUp(signUpForm);

    await authServices.verifyEmail('user-uuid', 'verify-token');
    await authServices.getMenu();
    await authServices.login({
      user_name: 'admin@example.com',
      password: 'Password1!',
    });
    const logoutRes = await authServices.logout();
    expect(logoutRes.data).toBeNull();

    await authServices.getGeographicalDivisions({ id_country: 'c-1' });
    await authServices.getGeographicalDivisionsTypes({ id_country: 'c-1' });
    const profileRes = await authServices.getProfileDetails('u-1');
    expect(profileRes.data.current).toBeNull();

    const updateForm = new FormData();
    updateForm.append('email', 'admin@example.com');
    updateForm.append('user_name', 'admin@example.com');
    await authServices.updateProfile('u-1', updateForm);

    await authServices.generateLinkResetPassword('admin@example.com');
    await authServices.resetPassword(
      { password: 'Password1!' },
      { id: 'u-1', token: 'tok-1' },
    );
    await authServices.requestEmailChange({
      current_password: 'Password1!',
      new_email: 'next@example.com',
    });
    await authServices.confirmEmailChange('u-1', 'tok-2');
    const sessionsRes = await authServices.getSessions();
    expect(sessionsRes.data).toHaveLength(1);
    await authServices.revokeSession('sess-1');
    await authServices.revokeAllSessions();

    expect(calls.map(c => c.specId)).toEqual([
      'catalogs.maritalStatuses.list',
      'catalogs.genders.list',
      'catalogs.countries.list',
      'catalogs.countries.public',
      'catalogs.geoDivisions.public',
      'profile.documentTypes.list',
      'auth.signUp',
      'auth.verifyEmail',
      'security.menus',
      'auth.login',
      'auth.logout',
      'catalogs.geoDivisions.list',
      'catalogs.geoDivisionTypes.list',
      'profile.detail',
      'auth.updateProfile',
      'auth.forgotPassword',
      'auth.resetPassword',
      'auth.changeEmailRequest',
      'auth.changeEmailConfirm',
      'auth.getSessions',
      'auth.revokeSession',
      'auth.revokeAllSessions',
    ]);

    const gendersCall = calls.find(c => c.specId === 'catalogs.genders.list');
    expect(gendersCall?.query).toEqual({ page: 1, per_page: 100 });
    const menuCall = calls.find(c => c.specId === 'security.menus');
    expect(menuCall?.path).toBe('security/menus');
  });

  it('rejects arbitrary untrusted URLs in verifyEmail and always targets auth/verify-email', async () => {
    const adapterSpy = vi.fn<AxiosAdapter>(async config => ({
      data: buildSuccessEnvelope(null),
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    }));
    httpClient.instance.defaults.adapter = adapterSpy;

    await expect(
      authServices.verifyEmail('u-1', 'tok-1', 'https://evil.example/steal'),
    ).rejects.toThrow('URL de verificación de correo inválida');
    expect(adapterSpy).not.toHaveBeenCalled();

    await authServices.verifyEmail(
      'u-1',
      'tok-1',
      'https://api.example.com/api/v1/auth/verify-email',
    );
    expect(adapterSpy).toHaveBeenCalledTimes(1);
    expect(adapterSpy.mock.calls[0][0].url).toBe('auth/verify-email');
    expect(adapterSpy.mock.calls[0][0].params).toEqual({
      id: 'u-1',
      token: 'tok-1',
    });
  });
});

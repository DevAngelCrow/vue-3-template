import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ErrorResponse } from '@/core/interfaces/httpClient.interface';
import { useAlertStore } from '@/core/store/useAlertStore';
import { useAuthStore } from '@/core/store/useAuthStore';
import { httpClient } from '@/core/utils/httpClient';
import * as tokenRefreshModule from '@/core/utils/tokenRefresh';

const routerPushMock = vi.fn();

vi.mock('@/core/router', () => ({
  default: {
    push: routerPushMock,
  },
}));

const makeResponse = (
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown,
  statusText = 'OK',
) => ({
  data,
  status,
  statusText,
  headers: new AxiosHeaders(),
  config,
});

const makeAxiosError = (
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown,
  statusText = 'Error',
) => {
  const response = makeResponse(config, status, data, statusText);
  return new AxiosError(
    `Request failed with status code ${status}`,
    AxiosError.ERR_BAD_REQUEST,
    config,
    {},
    response,
  );
};

describe('httpClient interceptors', () => {
  let originalAdapter:
    | AxiosAdapter
    | typeof httpClient.instance.defaults.adapter;

  beforeEach(() => {
    originalAdapter = httpClient.instance.defaults.adapter;
    routerPushMock.mockReset();
  });

  afterEach(() => {
    httpClient.instance.defaults.adapter = originalAdapter;
  });

  it('injects Authorization Bearer header when authStore has a token', async () => {
    const auth = useAuthStore();
    auth.setSession({
      id: 'user-1',
      user_name: 'admin@test.com',
      access_token: 'access-token-123',
      token_type: 'Bearer',
      user: 'Admin',
    });

    const adapter = vi.fn<AxiosAdapter>(async config =>
      makeResponse(config, 200, { statusCode: 200, data: { ok: true } }),
    );
    httpClient.instance.defaults.adapter = adapter;

    await httpClient.get('security/menus');

    expect(adapter).toHaveBeenCalledTimes(1);
    const reqConfig = adapter.mock.calls[0][0];
    expect(reqConfig.headers.get('Authorization')).toBe(
      'Bearer access-token-123',
    );
  });

  it('adds Idempotency-Key automatically on POST/PUT and excludes auth/* and FormData', async () => {
    const adapter = vi.fn<AxiosAdapter>(async config =>
      makeResponse(config, 200, { statusCode: 200, data: null }),
    );
    httpClient.instance.defaults.adapter = adapter;

    await httpClient.post('security/routes', { name: 'test' });
    await httpClient.put('security/routes/1', { name: 'test' });
    await httpClient.post('auth/login', { user_name: 'a', password: 'b' });
    await httpClient.post('auth/sign-up', new FormData());
    await httpClient.put('storage/provider-storages/1', new FormData());
    await httpClient.post(
      'security/role',
      { name: 'admin' },
      { idempotencyKey: false },
    );
    await httpClient.get('security/routes');

    const calls = adapter.mock.calls.map(c => c[0]);
    expect(calls[0].headers.get('Idempotency-Key')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(calls[1].headers.get('Idempotency-Key')).toBeTruthy();
    expect(calls[2].headers.get('Idempotency-Key')).toBeUndefined();
    expect(calls[3].headers.get('Idempotency-Key')).toBeUndefined();
    expect(calls[4].headers.get('Idempotency-Key')).toBeUndefined();
    expect(calls[5].headers.get('Idempotency-Key')).toBeUndefined();
    expect(calls[6].headers.get('Idempotency-Key')).toBeUndefined();
  });

  it('refreshes access token once on 401 and retries original request', async () => {
    const auth = useAuthStore();
    auth.setSession({
      id: 'user-1',
      user_name: 'admin@test.com',
      access_token: 'expired-token',
      token_type: 'Bearer',
      user: 'Admin',
    });

    const refreshSpy = vi
      .spyOn(tokenRefreshModule, 'refreshAccessToken')
      .mockImplementation(async () => {
        auth.setSession({
          id: 'user-1',
          user_name: 'admin@test.com',
          access_token: 'fresh-token-456',
          token_type: 'Bearer',
          user: 'Admin',
        });
        return 'fresh-token-456';
      });

    let attempt = 0;
    const adapter = vi.fn<AxiosAdapter>(async config => {
      attempt += 1;
      if (attempt === 1) {
        throw makeAxiosError(
          config,
          401,
          { statusCode: 401, message: 'Token expired' },
          'Unauthorized',
        );
      }
      return makeResponse(config, 200, {
        statusCode: 200,
        data: { recovered: true },
      });
    });
    httpClient.instance.defaults.adapter = adapter;

    const response = await httpClient.get<{
      statusCode: number;
      data: { recovered: boolean };
    }>('identity/users');

    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(adapter).toHaveBeenCalledTimes(2);
    expect(adapter.mock.calls[1][0].headers.get('Authorization')).toBe(
      'Bearer fresh-token-456',
    );
    expect(response.data.data.recovered).toBe(true);
  });

  it('closes session and redirects to login when 401 refresh fails', async () => {
    const auth = useAuthStore();
    auth.setSession({
      id: 'user-1',
      user_name: 'admin@test.com',
      access_token: 'expired-token',
      token_type: 'Bearer',
      user: 'Admin',
    });

    vi.spyOn(tokenRefreshModule, 'refreshAccessToken').mockResolvedValue(null);

    const adapter = vi.fn<AxiosAdapter>(async config => {
      throw makeAxiosError(
        config,
        401,
        { statusCode: 401, message: 'Unauthorized' },
        'Unauthorized',
      );
    });
    httpClient.instance.defaults.adapter = adapter;

    await expect(httpClient.get('identity/users')).rejects.toMatchObject({
      statusCode: 401,
    });

    expect(auth.token).toBeNull();
    expect(auth.user).toBeNull();
    await vi.waitFor(() => {
      expect(routerPushMock).toHaveBeenCalledWith({ name: 'login' });
    });
  });

  it('shows 403 alert on forbidden responses', async () => {
    const alert = useAlertStore();
    const showAlertSpy = vi.spyOn(alert, 'showAlert');

    const adapter = vi.fn<AxiosAdapter>(async config => {
      throw makeAxiosError(
        config,
        403,
        {
          statusCode: 403,
          message: 'No posee permisos para acceder a este recurso',
        },
        'Forbidden',
      );
    });
    httpClient.instance.defaults.adapter = adapter;

    await expect(httpClient.get('security/role')).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(showAlertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        title: '403 Acceso Denegado',
        content: 'No posee permisos para acceder a este recurso',
      }),
    );
  });

  it('normalizes ErrorResponse with string[] messages and respects skipGlobalAlert / skipErrorCodes', async () => {
    const alert = useAlertStore();
    const showAlertSpy = vi.spyOn(alert, 'showAlert');

    const adapter = vi.fn<AxiosAdapter>(async config => {
      throw makeAxiosError(
        config,
        400,
        {
          statusCode: 400,
          message: ['property filter_name should not exist', 'invalid field'],
          code: 'VALIDATION_ERROR',
          requestId: 'req-123',
        },
        'Bad Request',
      );
    });
    httpClient.instance.defaults.adapter = adapter;

    await expect(httpClient.get('identity/users')).rejects.toMatchObject<
      Partial<ErrorResponse>
    >({
      statusCode: 400,
      message: ['property filter_name should not exist', 'invalid field'],
      requestId: 'req-123',
    });

    expect(showAlertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        content: 'property filter_name should not exist, invalid field',
      }),
    );

    showAlertSpy.mockClear();

    await expect(
      httpClient.get('identity/users', undefined, { skipGlobalAlert: true }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(showAlertSpy).not.toHaveBeenCalled();

    await expect(
      httpClient.get('identity/users', undefined, {
        skipErrorCodes: ['VALIDATION_ERROR'],
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(showAlertSpy).not.toHaveBeenCalled();
  });
});

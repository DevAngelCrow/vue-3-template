import type {
  AxiosInstance,
  AxiosResponse,
  AxiosError,
  InternalAxiosRequestConfig,
} from 'axios';
import { AxiosHeaders } from 'axios';

import axiosInstance from '../config/axios';
import type {
  ErrorResponse,
  HttpClientRequestConfig,
  SuccessResponse,
} from '../interfaces/httpClient.interface';
import { useAlertStore } from '../store';
import { useAuthStore } from '../store/useAuthStore';
import { refreshAccessToken } from './tokenRefresh';

type RetriableRequestConfig = InternalAxiosRequestConfig & { _retry?: boolean };

const normalizeErrorMessage = (message: string | string[]): string =>
  Array.isArray(message) ? message.join(', ') : message;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const shouldSkipGlobalAlert = (
  config: unknown,
  errorCode?: string,
): boolean => {
  if (!isRecord(config)) return false;
  if (config.skipGlobalAlert === true) return true;
  if (
    errorCode &&
    Array.isArray(config.skipErrorCodes) &&
    config.skipErrorCodes.includes(errorCode)
  ) {
    return true;
  }
  return false;
};

// Endpoints where a 401 means "bad credentials / no session", never
// "access token expired": they must not trigger a silent refresh.
const NO_REFRESH_ENDPOINTS = [
  'auth/login',
  'auth/refresh-token',
  'auth/change-email/request',
];

const NON_SESSION_401_ENDPOINTS = ['auth/login', 'auth/change-email/request'];

const IDEMPOTENCY_EXCLUDED_ENDPOINTS = [
  'auth/login',
  'auth/refresh-token',
  'auth/sign-up',
  'auth/reset-password',
  'auth/forgot-password',
  'auth/logout',
  'auth/docs-access',
  'auth/change-email/request',
];

const isNoRefreshEndpoint = (url?: string) =>
  !!url && NO_REFRESH_ENDPOINTS.some(endpoint => url.includes(endpoint));

const isNonSession401Endpoint = (url?: string) =>
  !!url && NON_SESSION_401_ENDPOINTS.some(endpoint => url.includes(endpoint));

const isIdempotencyExcludedEndpoint = (url?: string) =>
  !!url &&
  IDEMPOTENCY_EXCLUDED_ENDPOINTS.some(endpoint => url.includes(endpoint));

const getIdempotencyOption = (
  config: InternalAxiosRequestConfig,
): string | false | undefined => {
  if ('idempotencyKey' in config) {
    const value = config.idempotencyKey;
    if (typeof value === 'string' || value === false) {
      return value;
    }
  }
  return undefined;
};

const isMultipartRequest = (config: InternalAxiosRequestConfig): boolean => {
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    return true;
  }
  const contentType = config.headers?.get?.('Content-Type');
  return (
    typeof contentType === 'string' &&
    contentType.toLowerCase().includes('multipart/form-data')
  );
};

const setIdempotencyHeaderIfNeeded = (config: InternalAxiosRequestConfig) => {
  const method = config.method?.toLowerCase();
  if (method !== 'post' && method !== 'put') {
    return;
  }

  const idempotencyOption = getIdempotencyOption(config);
  if (idempotencyOption === false) {
    return;
  }

  if (isIdempotencyExcludedEndpoint(config.url) || isMultipartRequest(config)) {
    return;
  }

  if (!config.headers) {
    config.headers = AxiosHeaders.from({});
  }

  if (
    config.headers.has('Idempotency-Key') ||
    config.headers.has('idempotency-key')
  ) {
    return;
  }

  const key =
    typeof idempotencyOption === 'string' && idempotencyOption.trim().length > 0
      ? idempotencyOption.trim()
      : crypto.randomUUID();
  config.headers.set('Idempotency-Key', key);
};

const setAuthorizationHeader = (
  config: InternalAxiosRequestConfig,
  token: string,
) => {
  if (!config.headers) {
    config.headers = AxiosHeaders.from({});
  }
  config.headers.set('Authorization', `Bearer ${token}`);
};

// Función para configurar los interceptores y envolver la instancia de Axios
const setupHttpClient = (api: AxiosInstance) => {
  // Configurar interceptores de petición
  api.interceptors.request.use(
    config => {
      // El access token vive solo en memoria (nunca en localStorage)
      const token = useAuthStore().token;
      if (token) {
        setAuthorizationHeader(config, token);
      }
      setIdempotencyHeaderIfNeeded(config);
      return config;
    },
    (error: AxiosError) => {
      return Promise.reject(error);
    },
  );

  // Configurar interceptores de respuesta
  api.interceptors.response.use(
    (response: AxiosResponse) => {
      return response;
    },
    async (error: AxiosError<ErrorResponse>) => {
      const alert = useAlertStore();

      if (error.response) {
        const responseData = error.response.data || {};
        const errorData: ErrorResponse = {
          message: responseData.message || 'Error en la respuesta del servidor',
          statusCode: error.response.status,
          errors: responseData.errors,
          code: responseData.code,
          errorCode: responseData.errorCode,
          error: responseData.error,
          retry_after: responseData.retry_after,
          requestId: responseData.requestId,
          timestamp: responseData.timestamp,
          path: responseData.path,
        };
        const formattedMessage = normalizeErrorMessage(errorData.message);
        console.error('Error de respuesta:', errorData);

        if (error.response.status === 401) {
          const originalRequest = error.config as
            | RetriableRequestConfig
            | undefined;

          // Credenciales inválidas en login o validación de contraseña actual: no cerrar sesión
          if (isNonSession401Endpoint(originalRequest?.url)) {
            const skipLoginToast = originalRequest?.url?.includes('auth/login');
            if (
              !skipLoginToast &&
              !shouldSkipGlobalAlert(
                originalRequest,
                errorData.code || errorData.errorCode,
              )
            ) {
              alert.showAlert({
                type: 'error',
                title: `${errorData.statusCode} ${error.response.statusText}`,
                content: formattedMessage,
              });
            }
            return Promise.reject(errorData);
          }

          // Access token expirado: refresh silencioso con la cookie HttpOnly
          // y reintento único de la petición original.
          if (
            originalRequest &&
            !originalRequest._retry &&
            !isNoRefreshEndpoint(originalRequest.url)
          ) {
            originalRequest._retry = true;
            const newToken = await refreshAccessToken();
            if (newToken) {
              setAuthorizationHeader(originalRequest, newToken);
              return api(originalRequest);
            }
          }

          const auth = useAuthStore();
          auth.closeSession();
          import('../router').then(({ default: router }) => {
            router.push({ name: 'login' });
          });
          return Promise.reject(errorData);
        }

        if (error.response.status === 403) {
          alert.showAlert({
            type: 'error',
            title: '403 Acceso Denegado',
            content:
              formattedMessage ||
              'No tienes permisos suficientes para realizar esta acción.',
          });
          return Promise.reject(errorData);
        }

        const errorCode = errorData.code || errorData.errorCode;
        const skipGlobalAlert = shouldSkipGlobalAlert(error.config, errorCode);

        if (!skipGlobalAlert) {
          alert.showAlert({
            type: 'error',
            title: `${errorData.statusCode} ${error.response.statusText}`,
            content: formattedMessage,
          });
        }

        return Promise.reject(errorData);
      } else if (error.request) {
        const errorData: ErrorResponse = {
          message:
            'No se recibió respuesta del servidor. Verifica tu conexión a internet.',
        };
        console.error('Error de red:', errorData);
        if (!shouldSkipGlobalAlert(error.config)) {
          alert.showAlert({
            type: 'error',
            title: `Error de conexión`,
            content:
              'No se recibió respuesta del servidor. Verifica tu conexión a internet.',
          });
        }
        return Promise.reject(errorData);
      } else {
        const errorData: ErrorResponse = {
          message:
            error.message || 'Error desconocido al configurar la petición.',
        };
        console.error('Error de configuración de la petición:', errorData);
        return Promise.reject(errorData);
      }
    },
  );

  return {
    get: <T>(
      url: string,
      params?: HttpClientRequestConfig['params'],
      config?: HttpClientRequestConfig,
    ) => api.get<T>(url, { ...config, params }) as Promise<SuccessResponse<T>>,
    post: <T>(url: string, data?: unknown, config?: HttpClientRequestConfig) =>
      api.post<T>(url, data, config) as Promise<SuccessResponse<T>>,
    put: <T>(url: string, data?: unknown, config?: HttpClientRequestConfig) =>
      api.put<T>(url, data, config) as Promise<SuccessResponse<T>>,
    delete: <T>(url: string, config?: HttpClientRequestConfig) =>
      api.delete<T>(url, config) as Promise<SuccessResponse<T>>,
    patch: <T>(url: string, data?: unknown, config?: HttpClientRequestConfig) =>
      api.patch<T>(url, data, config) as Promise<SuccessResponse<T>>,
    instance: api,
  };
};

export const httpClient = setupHttpClient(axiosInstance);

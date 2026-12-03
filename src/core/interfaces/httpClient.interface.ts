import type { AxiosRequestConfig, AxiosResponseHeaders } from 'axios';

export type { ApiCursorResponseGeneric } from '../services/interfaces/apiCursorResponseGeneric.interface';

export interface HttpClientRequestConfig extends AxiosRequestConfig {
  /** Si es true, omite la alerta global en respuestas HTTP de error (excepto 401/403). */
  skipGlobalAlert?: boolean;
  /** Lista opcional de códigos de error (`code` / `errorCode`) que omiten la alerta global. */
  skipErrorCodes?: string[];
  /** Llave explícita para Idempotency-Key o `false` para desactivar su envío automático en POST/PUT. */
  idempotencyKey?: string | false;
}

export interface SuccessResponse<T> {
  data: T;
  status: number;
  statusText: string;
  headers: AxiosResponseHeaders;
  config: HttpClientRequestConfig;
  request?: unknown;
}

export interface ErrorResponse {
  message: string | string[];
  statusCode?: number;
  errors?: unknown;
  code?: string;
  errorCode?: string;
  error?: string;
  retry_after?: string;
  requestId?: string;
  timestamp?: string;
  path?: string;
}

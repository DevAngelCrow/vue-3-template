import type { Page, Route } from '@playwright/test';

import {
  buildCursorPaginatedEnvelope,
  buildPaginatedEnvelope,
  buildSuccessEnvelope,
  buildValidationErrorEnvelope,
  findContractSpec,
  normalizeApiRelativePath,
  validateRequestAgainstContract,
} from '../../contracts/backend-contract.registry';

export interface RecordedApiRequest {
  specId: string;
  method: string;
  path: string;
  query: Record<string, string>;
  body: unknown;
  headers: Record<string, string>;
}

export interface MockHandlerResult {
  status?: number;
  body: unknown;
}

export type ContractMockHandler = (
  req: RecordedApiRequest,
) => MockHandlerResult | Promise<MockHandlerResult>;

export interface InstallContractMockOptions {
  handlers?: Record<string, ContractMockHandler>;
  /** Respuestas puntuales por contador de llamadas (útil para simular 401 -> refresh -> retry). */
  onRequest?: (
    req: RecordedApiRequest,
    attemptBySpec: number,
  ) => MockHandlerResult | undefined | Promise<MockHandlerResult | undefined>;
}

export const isRealApiMode = (): boolean =>
  process.env.PLAYWRIGHT_USE_REAL_API === 'true';

const buildCorsHeaders = (origin?: string): Record<string, string> => ({
  'access-control-allow-origin': origin || 'http://localhost:5173',
  'access-control-allow-credentials': 'true',
  'access-control-allow-methods': 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
  'access-control-allow-headers':
    'Content-Type,Authorization,Idempotency-Key,idempotency-key,X-Request-ID,x-request-id,Accept,Origin,X-Requested-With',
  'access-control-expose-headers':
    'X-Request-ID,X-Idempotent-Replayed,Content-Disposition',
});

const defaultResponseForSpec = (envelope: string, status: number) => {
  if (envelope === 'success-paginated') {
    return { status, body: buildPaginatedEnvelope([], { statusCode: status }) };
  }
  if (envelope === 'success-cursor') {
    return { status, body: buildCursorPaginatedEnvelope([], null, status) };
  }
  return { status, body: buildSuccessEnvelope(null, status) };
};

export async function installContractMock(
  page: Page,
  options: InstallContractMockOptions = {},
): Promise<{ requests: RecordedApiRequest[] }> {
  const requests: RecordedApiRequest[] = [];
  if (isRealApiMode()) {
    return { requests };
  }

  const attemptCounts = new Map<string, number>();

  await page.route('**/api/v1/**', async (route: Route) => {
    const request = route.request();
    const method = request.method().toUpperCase();
    const headers = request.headers();
    const corsHeaders = buildCorsHeaders(headers['origin']);

    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }

    const url = new URL(request.url());
    const path = normalizeApiRelativePath(url.pathname);
    const query: Record<string, string> = {};
    url.searchParams.forEach((value, key) => {
      query[key] = value;
    });

    const spec = findContractSpec(method, path);
    if (!spec) {
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify(
          buildValidationErrorEnvelope(
            `Unknown API endpoint in strict contract mock: ${method} /api/v1/${path}`,
            404,
            'Not Found',
          ),
        ),
      });
      return;
    }

    let parsedBody: unknown = undefined;
    if (!spec.isMultipart) {
      const postData = request.postData();
      if (postData) {
        try {
          parsedBody = JSON.parse(postData);
        } catch {
          parsedBody = postData;
        }
      }
    }

    const failure = validateRequestAgainstContract(spec, {
      method,
      path,
      query,
      body: parsedBody,
      headers,
    });

    if (failure) {
      await route.fulfill({
        status: failure.statusCode,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify(
          buildValidationErrorEnvelope(
            failure.message,
            failure.statusCode,
            failure.error,
          ),
        ),
      });
      return;
    }

    const recorded: RecordedApiRequest = {
      specId: spec.id,
      method,
      path,
      query,
      body: parsedBody,
      headers,
    };
    requests.push(recorded);

    const nextAttempt = (attemptCounts.get(spec.id) ?? 0) + 1;
    attemptCounts.set(spec.id, nextAttempt);

    if (options.onRequest) {
      const override = await options.onRequest(recorded, nextAttempt);
      if (override) {
        await route.fulfill({
          status: override.status ?? spec.successStatus,
          contentType: 'application/json',
          headers: corsHeaders,
          body: JSON.stringify(override.body),
        });
        return;
      }
    }

    const customHandler = options.handlers?.[spec.id];
    const result = customHandler
      ? await customHandler(recorded)
      : defaultResponseForSpec(spec.responseEnvelope, spec.successStatus);

    await route.fulfill({
      status: result.status ?? spec.successStatus,
      contentType: 'application/json',
      headers: corsHeaders,
      body: JSON.stringify(result.body),
    });
  });

  return { requests };
}

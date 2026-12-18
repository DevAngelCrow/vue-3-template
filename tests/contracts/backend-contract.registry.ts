export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type ResponseEnvelopeType =
  'success-single' | 'success-paginated' | 'success-cursor';

export interface ContractEndpointSpec {
  id: string;
  method: HttpMethod;
  /** Path relativo bajo `/api/v1/` (sin leading ni trailing slash), con `:param` para segmentos dinámicos. */
  pathPattern: string;
  requiresAuth: boolean;
  requiresIdempotencyKey: boolean;
  isMultipart?: boolean;
  allowedQueryParams: readonly string[];
  requiredBodyFields?: readonly string[];
  allowedBodyFields?: readonly string[];
  forbiddenBodyFields?: readonly string[];
  responseEnvelope: ResponseEnvelopeType;
  successStatus: number;
}

export interface ValidationFailure {
  statusCode: 400 | 401;
  message: string[];
  error: string;
}

export interface IncomingRequestSnapshot {
  method: string;
  /** Path relativo después de `/api/v1/` (sin query string ni slashes externos). */
  path: string;
  query: Record<string, unknown>;
  body?: unknown;
  headers: Record<string, string | undefined>;
}

const UUID_OR_ID_SEGMENT = '[^/]+';

export const normalizeApiRelativePath = (url: string): string => {
  const withoutOrigin = url.replace(/^https?:\/\/[^/]+/i, '');
  const withoutQuery = withoutOrigin.split('?')[0] || '';
  return withoutQuery
    .replace(/^\/?api\/v1\/?/i, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');
};

export const matchPathPattern = (
  pattern: string,
  actualPath: string,
): boolean => {
  const escaped = pattern
    .split('/')
    .map(segment =>
      segment.startsWith(':')
        ? UUID_OR_ID_SEGMENT
        : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    )
    .join('/');
  return new RegExp(`^${escaped}$`).test(actualPath);
};

export const findContractSpec = (
  method: string,
  relativePath: string,
): ContractEndpointSpec | undefined => {
  const upperMethod = method.toUpperCase();
  const normalized = normalizeApiRelativePath(relativePath);
  const candidates = BACKEND_CONTRACT_REGISTRY.filter(
    spec =>
      spec.method === upperMethod &&
      matchPathPattern(spec.pathPattern, normalized),
  );
  // Prefer exact static path matches over parameterized `:id` matches
  candidates.sort((a, b) => {
    const aParams = (a.pathPattern.match(/:/g) || []).length;
    const bParams = (b.pathPattern.match(/:/g) || []).length;
    return aParams - bParams;
  });
  return candidates[0];
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  !(typeof FormData !== 'undefined' && value instanceof FormData);

export const validateRequestAgainstContract = (
  spec: ContractEndpointSpec,
  req: IncomingRequestSnapshot,
): ValidationFailure | null => {
  const errors: string[] = [];

  if (spec.requiresAuth) {
    const authHeader =
      req.headers['authorization'] ?? req.headers['Authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return {
        statusCode: 401,
        message: ['Unauthorized'],
        error: 'Unauthorized',
      };
    }
  }

  if (spec.requiresIdempotencyKey) {
    const idemKey =
      req.headers['idempotency-key'] ?? req.headers['Idempotency-Key'];
    if (!idemKey || !idemKey.trim()) {
      errors.push('Missing required Idempotency-Key header');
    }
  }

  for (const key of Object.keys(req.query)) {
    if (req.query[key] === undefined) continue;
    if (!spec.allowedQueryParams.includes(key)) {
      errors.push(`property ${key} should not exist`);
    }
  }

  if (!spec.isMultipart && isPlainObject(req.body)) {
    const reportedKeys = new Set<string>();
    if (spec.forbiddenBodyFields) {
      for (const forbidden of spec.forbiddenBodyFields) {
        if (forbidden in req.body && req.body[forbidden] !== undefined) {
          errors.push(`property ${forbidden} should not exist`);
          reportedKeys.add(forbidden);
        }
      }
    }
    if (spec.allowedBodyFields) {
      for (const key of Object.keys(req.body)) {
        if (req.body[key] === undefined || reportedKeys.has(key)) continue;
        if (!spec.allowedBodyFields.includes(key)) {
          errors.push(`property ${key} should not exist`);
        }
      }
    }
    if (spec.requiredBodyFields) {
      for (const required of spec.requiredBodyFields) {
        if (!(required in req.body) || req.body[required] === undefined) {
          errors.push(`${required} should not be empty`);
        }
      }
    }
  }

  if (errors.length > 0) {
    return {
      statusCode: 400,
      message: errors,
      error: 'Bad Request',
    };
  }

  return null;
};

export const buildSuccessEnvelope = <T>(
  data: T,
  statusCode = 200,
  message = 'Operación exitosa',
) => ({
  statusCode,
  data,
  message,
  timestamp: '2026-01-01T00:00:00.000Z',
});

export const buildPaginatedEnvelope = <T>(
  items: T[],
  options: {
    page?: number;
    per_page?: number;
    total_items?: number;
    statusCode?: number;
    message?: string;
  } = {},
) => {
  const current_page = options.page ?? 1;
  const per_page = options.per_page ?? 20;
  const total_items = options.total_items ?? items.length;
  const total_pages =
    total_items === 0 ? 0 : Math.ceil(total_items / Math.max(1, per_page));
  const has_next_page = current_page < total_pages;
  const has_previous_page = total_pages > 0 && current_page > 1;
  return {
    statusCode: options.statusCode ?? 200,
    data: items,
    meta: {
      current_page,
      per_page,
      total_items,
      total_pages,
      has_next_page,
      has_previous_page,
    },
    message: options.message ?? 'Datos obtenidos correctamente',
    timestamp: '2026-01-01T00:00:00.000Z',
  };
};

export const buildCursorPaginatedEnvelope = <T>(
  items: T[],
  next_cursor: string | null = null,
  statusCode = 200,
  message = 'Datos obtenidos correctamente',
  limit = 20,
) => ({
  statusCode,
  data: items,
  meta: {
    next_cursor,
    limit,
    has_next_page: next_cursor !== null,
  },
  message,
  timestamp: '2026-01-01T00:00:00.000Z',
});

export const buildValidationErrorEnvelope = (
  message: string | string[],
  statusCode = 400,
  error = 'Bad Request',
) => ({
  statusCode,
  message,
  error,
  timestamp: '2026-01-01T00:00:00.000Z',
});

export const BACKEND_CONTRACT_REGISTRY: readonly ContractEndpointSpec[] = [
  // ======================== AUTH & PROFILE ========================
  {
    id: 'auth.signUp',
    method: 'POST',
    pathPattern: 'auth/sign-up',
    requiresAuth: false,
    requiresIdempotencyKey: false,
    isMultipart: true,
    allowedQueryParams: [],
    requiredBodyFields: ['email', 'password'],
    allowedBodyFields: [
      'email',
      'password',
      'first_name',
      'middle_name',
      'last_name',
      'birthdate',
      'id_gender',
      'id_marital_status',
      'phone',
      'nationalities',
      'turnstile_token',
    ],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'auth.login',
    method: 'POST',
    pathPattern: 'auth/login',
    requiresAuth: false,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    requiredBodyFields: ['user_name', 'password'],
    allowedBodyFields: ['user_name', 'password', 'turnstile_token'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'auth.verifyEmail',
    method: 'GET',
    pathPattern: 'auth/verify-email',
    requiresAuth: false,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['id', 'token'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'auth.logout',
    method: 'POST',
    pathPattern: 'auth/logout',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'auth.refreshToken',
    method: 'POST',
    pathPattern: 'auth/refresh-token',
    requiresAuth: false,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'auth.updateProfile',
    method: 'PUT',
    pathPattern: 'auth/update-profile/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    isMultipart: true,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'auth.forgotPassword',
    method: 'POST',
    pathPattern: 'auth/forgot-password',
    requiresAuth: false,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    requiredBodyFields: ['email'],
    allowedBodyFields: ['email', 'turnstile_token'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'auth.resetPassword',
    method: 'PUT',
    pathPattern: 'auth/reset-password',
    requiresAuth: false,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    requiredBodyFields: ['password', 'token', 'id'],
    allowedBodyFields: ['password', 'token', 'id'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'auth.changeEmailRequest',
    method: 'POST',
    pathPattern: 'auth/change-email/request',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    requiredBodyFields: ['current_password', 'new_email'],
    allowedBodyFields: ['current_password', 'new_email'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'auth.changeEmailConfirm',
    method: 'GET',
    pathPattern: 'auth/change-email/confirm',
    requiresAuth: false,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['id', 'token'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'auth.getSessions',
    method: 'GET',
    pathPattern: 'auth/sessions',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'auth.revokeSession',
    method: 'DELETE',
    pathPattern: 'auth/sessions/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'auth.revokeAllSessions',
    method: 'DELETE',
    pathPattern: 'auth/sessions',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'security.menus',
    method: 'GET',
    pathPattern: 'security/menus',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'profile.detail',
    method: 'GET',
    pathPattern: 'profile/people/detail/:id_user',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },

  // ======================== ADMIN / IAM ========================
  {
    id: 'admin.routes.list',
    method: 'GET',
    pathPattern: 'security/routes',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['page', 'per_page', 'name', 'active', 'id_parent'],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'admin.routes.create',
    method: 'POST',
    pathPattern: 'security/routes',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: [
      'name',
      'description',
      'icon',
      'uri',
      'active',
      'show',
      'order',
      'title',
      'required_auth',
      'permissions_id',
    ],
    allowedBodyFields: [
      'name',
      'description',
      'icon',
      'uri',
      'active',
      'show',
      'order',
      'title',
      'required_auth',
      'permissions_id',
      'id_parent',
      'child_route',
    ],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'admin.routes.update',
    method: 'PUT',
    pathPattern: 'security/routes/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: [
      'name',
      'description',
      'icon',
      'uri',
      'active',
      'show',
      'order',
      'title',
      'required_auth',
      'permissions_id',
    ],
    allowedBodyFields: [
      'name',
      'description',
      'icon',
      'uri',
      'active',
      'show',
      'order',
      'title',
      'required_auth',
      'permissions_id',
      'id_parent',
      'child_route',
    ],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.routes.toggle',
    method: 'PATCH',
    pathPattern: 'security/routes/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.routes.get',
    method: 'GET',
    pathPattern: 'security/routes/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.permissions.list',
    method: 'GET',
    pathPattern: 'security/permissions',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [
      'page',
      'per_page',
      'name',
      'active',
      'category_permission_id',
    ],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'admin.permissions.create',
    method: 'POST',
    pathPattern: 'security/permissions',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: [
      'name',
      'id_category_permissions',
      'description',
      'active',
    ],
    allowedBodyFields: [
      'name',
      'id_category_permissions',
      'description',
      'active',
    ],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'admin.permissions.update',
    method: 'PUT',
    pathPattern: 'security/permissions/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: [
      'name',
      'id_category_permissions',
      'description',
      'active',
    ],
    allowedBodyFields: [
      'name',
      'id_category_permissions',
      'description',
      'active',
    ],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.permissions.toggle',
    method: 'PATCH',
    pathPattern: 'security/permissions/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.categoryPermissions.list',
    method: 'GET',
    pathPattern: 'security/category-permissions',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['page', 'per_page', 'name', 'active'],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'admin.categoryPermissions.create',
    method: 'POST',
    pathPattern: 'security/category-permissions',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'description', 'active'],
    allowedBodyFields: ['name', 'description', 'active'],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'admin.categoryPermissions.update',
    method: 'PUT',
    pathPattern: 'security/category-permissions/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'description', 'active'],
    allowedBodyFields: ['name', 'description', 'active'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.categoryPermissions.toggle',
    method: 'PATCH',
    pathPattern: 'security/category-permissions/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.role.list',
    method: 'GET',
    pathPattern: 'security/role',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['page', 'per_page', 'name', 'id_status'],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'admin.role.create',
    method: 'POST',
    pathPattern: 'security/role',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: [
      'name',
      'description',
      'id_status',
      'code',
      'permissions_id',
    ],
    allowedBodyFields: [
      'name',
      'description',
      'id_status',
      'code',
      'permissions_id',
    ],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'admin.role.update',
    method: 'PUT',
    pathPattern: 'security/role/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: [
      'name',
      'description',
      'id_status',
      'code',
      'permissions_id',
    ],
    allowedBodyFields: [
      'name',
      'description',
      'id_status',
      'code',
      'permissions_id',
    ],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.role.toggle',
    method: 'PATCH',
    pathPattern: 'security/role/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.role.get',
    method: 'GET',
    pathPattern: 'security/role/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.users.list',
    method: 'GET',
    pathPattern: 'identity/users',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['page', 'per_page', 'name', 'email', 'id_status'],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'admin.userRole.get',
    method: 'GET',
    pathPattern: 'security/user-role/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.userRole.update',
    method: 'PUT',
    pathPattern: 'security/user-role/:id_user',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['id_role'],
    allowedBodyFields: ['id_role'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.audit.logs',
    method: 'GET',
    pathPattern: 'audit/logs',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [
      'page',
      'per_page',
      'action',
      'user_id',
      'entity_type',
      'request_id',
      'from',
      'to',
    ],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'admin.providerStorages.list',
    method: 'GET',
    pathPattern: 'storage/provider-storages',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['page', 'per_page', 'filter'],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'admin.providerStorages.get',
    method: 'GET',
    pathPattern: 'storage/provider-storages/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.providerStorages.create',
    method: 'POST',
    pathPattern: 'storage/provider-storages',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'code', 'description'],
    allowedBodyFields: ['name', 'code', 'description', 'active'],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'admin.providerStorages.update',
    method: 'PUT',
    pathPattern: 'storage/provider-storages/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'code', 'description'],
    allowedBodyFields: ['name', 'code', 'description', 'active'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.providerStorages.delete',
    method: 'DELETE',
    pathPattern: 'storage/provider-storages/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.storageFiles.list',
    method: 'GET',
    pathPattern: 'storage/storage-files',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['page', 'per_page', 'id_provider'],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'admin.storageFiles.upload',
    method: 'POST',
    pathPattern: 'storage/storage-files',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    isMultipart: true,
    allowedQueryParams: ['provider_code', 'folder'],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },

  // ======================== CATALOGS ========================
  {
    id: 'catalogs.countries.public',
    method: 'GET',
    pathPattern: 'catalogs/countries/public',
    requiresAuth: false,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.countries.list',
    method: 'GET',
    pathPattern: 'catalogs/countries',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [
      'page',
      'per_page',
      'filter_name',
      'status',
      'status_boolean',
    ],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'catalogs.countries.create',
    method: 'POST',
    pathPattern: 'catalogs/countries',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'abbreviation', 'code', 'iso2', 'phone_code'],
    allowedBodyFields: [
      'name',
      'abbreviation',
      'code',
      'iso2',
      'phone_code',
      'phone_mask',
      'active',
    ],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'catalogs.countries.update',
    method: 'PUT',
    pathPattern: 'catalogs/countries/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'abbreviation', 'code', 'iso2', 'phone_code'],
    allowedBodyFields: [
      'name',
      'abbreviation',
      'code',
      'iso2',
      'phone_code',
      'phone_mask',
      'active',
    ],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.countries.toggle',
    method: 'PATCH',
    pathPattern: 'catalogs/countries/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.globalStatuses.list',
    method: 'GET',
    pathPattern: 'catalogs/global-statuses',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [
      'page',
      'per_page',
      'filter_name',
      'status',
      'status_boolean',
      'id_category',
      'code_category',
    ],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'catalogs.globalStatuses.create',
    method: 'POST',
    pathPattern: 'catalogs/global-statuses',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: [
      'name',
      'description',
      'code',
      'state_color',
      'text_color',
      'id_category_status',
    ],
    allowedBodyFields: [
      'name',
      'description',
      'code',
      'state_color',
      'text_color',
      'id_category_status',
      'active',
    ],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'catalogs.globalStatuses.update',
    method: 'PUT',
    pathPattern: 'catalogs/global-statuses/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: [
      'name',
      'description',
      'code',
      'state_color',
      'text_color',
      'id_category_status',
    ],
    allowedBodyFields: [
      'name',
      'description',
      'code',
      'state_color',
      'text_color',
      'id_category_status',
      'active',
    ],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.globalStatuses.toggle',
    method: 'PATCH',
    pathPattern: 'catalogs/global-statuses/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.categoriesStatus.list',
    method: 'GET',
    pathPattern: 'catalogs/categories-status',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [
      'page',
      'per_page',
      'filter_name',
      'status',
      'status_boolean',
    ],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'catalogs.categoriesStatus.create',
    method: 'POST',
    pathPattern: 'catalogs/categories-status',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'code', 'description'],
    allowedBodyFields: ['name', 'code', 'description', 'active'],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'catalogs.categoriesStatus.update',
    method: 'PUT',
    pathPattern: 'catalogs/categories-status/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'code', 'description'],
    allowedBodyFields: ['name', 'code', 'description', 'active'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.categoriesStatus.toggle',
    method: 'PATCH',
    pathPattern: 'catalogs/categories-status/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'profile.documentTypes.list',
    method: 'GET',
    pathPattern: 'profile/document-types',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [
      'page',
      'per_page',
      'filter_name',
      'status',
      'status_boolean',
    ],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'profile.documentTypes.create',
    method: 'POST',
    pathPattern: 'profile/document-types',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'description'],
    allowedBodyFields: ['name', 'description', 'mask', 'active'],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'profile.documentTypes.update',
    method: 'PUT',
    pathPattern: 'profile/document-types/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'description'],
    allowedBodyFields: ['name', 'description', 'mask', 'active'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'profile.documentTypes.toggle',
    method: 'PATCH',
    pathPattern: 'profile/document-types/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.genders.list',
    method: 'GET',
    pathPattern: 'catalogs/genders',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['page', 'per_page', 'filter'],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'catalogs.maritalStatuses.list',
    method: 'GET',
    pathPattern: 'catalogs/marital-statuses',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['page', 'per_page', 'filter'],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'catalogs.geoDivisionTypes.list',
    method: 'GET',
    pathPattern: 'catalogs/geographic-division-types',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['page', 'per_page', 'filter', 'active', 'id_country'],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'catalogs.geoDivisionTypes.get',
    method: 'GET',
    pathPattern: 'catalogs/geographic-division-types/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.geoDivisionTypes.create',
    method: 'POST',
    pathPattern: 'catalogs/geographic-division-types',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'level', 'id_country'],
    allowedBodyFields: ['name', 'level', 'id_country', 'active'],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'catalogs.geoDivisionTypes.update',
    method: 'PUT',
    pathPattern: 'catalogs/geographic-division-types/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'level', 'id_country'],
    allowedBodyFields: ['name', 'level', 'id_country', 'active'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.geoDivisionTypes.toggle',
    method: 'PATCH',
    pathPattern: 'catalogs/geographic-division-types/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.geoDivisions.public',
    method: 'GET',
    pathPattern: 'catalogs/geographic-divisions/public',
    requiresAuth: false,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['id_country', 'level'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.geoDivisions.cursor',
    method: 'GET',
    pathPattern: 'catalogs/geographic-divisions/cursor',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [
      'cursor',
      'limit',
      'filter',
      'active',
      'id_country',
      'id_parent',
      'id_type',
    ],
    responseEnvelope: 'success-cursor',
    successStatus: 200,
  },
  {
    id: 'catalogs.geoDivisions.list',
    method: 'GET',
    pathPattern: 'catalogs/geographic-divisions',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [
      'page',
      'per_page',
      'filter',
      'active',
      'id_country',
      'id_parent',
      'id_type',
      'level',
    ],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'catalogs.geoDivisions.get',
    method: 'GET',
    pathPattern: 'catalogs/geographic-divisions/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.geoDivisions.create',
    method: 'POST',
    pathPattern: 'catalogs/geographic-divisions',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'id_country', 'id_type'],
    allowedBodyFields: [
      'name',
      'description',
      'id_country',
      'id_type',
      'id_parent',
      'active',
    ],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'catalogs.geoDivisions.update',
    method: 'PUT',
    pathPattern: 'catalogs/geographic-divisions/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['name', 'id_country', 'id_type'],
    allowedBodyFields: [
      'name',
      'description',
      'id_country',
      'id_type',
      'id_parent',
      'active',
    ],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.geoDivisions.toggle',
    method: 'PATCH',
    pathPattern: 'catalogs/geographic-divisions/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.documentPrefixes.list',
    method: 'GET',
    pathPattern: 'catalogs/document-prefixes',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.documentPrefixes.getByCode',
    method: 'GET',
    pathPattern: 'catalogs/document-prefixes/:code',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.documentPrefixes.create',
    method: 'POST',
    pathPattern: 'catalogs/document-prefixes',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['code', 'prefix', 'name', 'entity_target'],
    allowedBodyFields: [
      'code',
      'prefix',
      'name',
      'description',
      'entity_target',
      'padding',
      'reset_yearly',
      'separator',
      'current_value',
      'active',
    ],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'catalogs.documentPrefixes.update',
    method: 'PUT',
    pathPattern: 'catalogs/document-prefixes/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    allowedBodyFields: [
      'prefix',
      'name',
      'description',
      'entity_target',
      'padding',
      'reset_yearly',
      'separator',
      'current_value',
      'active',
    ],
    forbiddenBodyFields: ['id', 'code'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'catalogs.documentPrefixes.toggleStatus',
    method: 'PATCH',
    pathPattern: 'catalogs/document-prefixes/:id/status',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },

  // ======================== TEMPLATES ========================
  {
    id: 'admin.templates.list',
    method: 'GET',
    pathPattern: 'templates',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [
      'page',
      'per_page',
      'filter_name',
      'category_code',
      'is_customized',
      'status',
      'status_boolean',
    ],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'admin.templates.get',
    method: 'GET',
    pathPattern: 'templates/:id',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.templates.create',
    method: 'POST',
    pathPattern: 'templates',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['id_category', 'code', 'name', 'html_content'],
    allowedBodyFields: [
      'id_category',
      'code',
      'name',
      'description',
      'subject',
      'html_content',
      'design_json',
      'required_variables',
      'optional_variables',
      'change_note',
    ],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'admin.templates.update',
    method: 'PUT',
    pathPattern: 'templates/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['html_content'],
    allowedBodyFields: [
      'name',
      'description',
      'subject',
      'html_content',
      'design_json',
      'change_note',
    ],
    forbiddenBodyFields: [
      'id',
      'id_category',
      'code',
      'required_variables',
      'optional_variables',
      'is_system',
      'active',
    ],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.templates.restoreDefault',
    method: 'POST',
    pathPattern: 'templates/:id/restore-default',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.templates.versions',
    method: 'GET',
    pathPattern: 'templates/:id/versions',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['page', 'per_page'],
    responseEnvelope: 'success-paginated',
    successStatus: 200,
  },
  {
    id: 'admin.templates.rollback',
    method: 'POST',
    pathPattern: 'templates/:id/rollback/:versionId',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    allowedBodyFields: ['change_note'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.templates.toggle',
    method: 'PATCH',
    pathPattern: 'templates/:id/toggle',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: [],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.templates.testEmail',
    method: 'POST',
    pathPattern: 'templates/:id/test-email',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['to_email'],
    allowedBodyFields: ['to_email', 'subject', 'html_content'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.templateCategories.list',
    method: 'GET',
    pathPattern: 'template-categories',
    requiresAuth: true,
    requiresIdempotencyKey: false,
    allowedQueryParams: ['status', 'status_boolean'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
  {
    id: 'admin.templateCategories.create',
    method: 'POST',
    pathPattern: 'template-categories',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    requiredBodyFields: ['code', 'name', 'editor_type'],
    allowedBodyFields: ['code', 'name', 'description', 'editor_type'],
    responseEnvelope: 'success-single',
    successStatus: 201,
  },
  {
    id: 'admin.templateCategories.update',
    method: 'PUT',
    pathPattern: 'template-categories/:id',
    requiresAuth: true,
    requiresIdempotencyKey: true,
    allowedQueryParams: [],
    allowedBodyFields: ['name', 'description', 'active'],
    forbiddenBodyFields: ['id', 'code', 'editor_type'],
    responseEnvelope: 'success-single',
    successStatus: 200,
  },
];

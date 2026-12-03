import type { ApiPostResponse } from '@/core/services/apiPostResponse.interface';
import type { ApiResponseGeneric } from '@/core/services/interfaces/apiResponseGeneric.interface';
import type { paginateParams } from '@/core/services/interfaces/params.paginate.interface';
import { httpClient } from '@/core/utils/httpClient';

import type {
  AuditLogResponse,
  AuditLogsQueryParams,
} from '../interfaces/audit/audit-log.interface';
import type { CategoryPermissionForm } from '../interfaces/category-permissions/category-permission-form.interface';
import type { CategoryPermissionsResponse } from '../interfaces/category-permissions/category-permissions-response.interface';
import type { PermissionForm } from '../interfaces/permissions/permission.form.interface';
import type { PermissionsResponse } from '../interfaces/permissions/permissions.response.interface';
import type { RoleForm } from '../interfaces/role/role.form.interface';
import type { RoleResponse } from '../interfaces/role/role.response.interface';
import type { RouteResponseById } from '../interfaces/routes/route-by-id.response.interface';
import type { RouteForm } from '../interfaces/routes/route-form.interface';
import type { RoutesResponse } from '../interfaces/routes/routes.response.interface';
import type {
  ProviderStorageForm,
  ProviderStorageQueryParams,
  ProviderStorageResponse,
} from '../interfaces/storage/provider-storage.interface';
import type {
  StorageFileResponse,
  StorageFilesQueryParams,
  UploadStorageFileParams,
} from '../interfaces/storage/storage-file.interface';
import type { UserRoleByIdResponse } from '../interfaces/user-role/user-role-by-id.response.interface';
import type { UserRoleUpdateForm } from '../interfaces/user-role/user-role-update.form.interface';
import type { UsersResponse } from '../interfaces/user-role/users.response.interface';

export interface ParamsFilter {
  active?: boolean;
  name?: string;
}

export interface RoutesFilterParams {
  active?: boolean;
  name?: string;
  id_parent?: string;
}

export interface PermissionsFilterParams {
  name?: string;
  active?: boolean;
  category_permission_id?: string;
}

export interface RolesFilterParams {
  name?: string;
  id_status?: string;
}

export interface UsersFilterParams {
  name?: string;
  email?: string;
  id_status?: string;
}

const getAllRoutes = async (
  params: paginateParams & RoutesFilterParams,
): Promise<ApiResponseGeneric<RoutesResponse>> => {
  const response = await httpClient.get<ApiResponseGeneric<RoutesResponse>>(
    'security/routes',
    params,
  );
  return response.data;
};

const getAllRoutesWithOutPaginate = async (
  params: paginateParams = { page: 1, per_page: 100 },
): Promise<ApiResponseGeneric<RoutesResponse>> => {
  const response = await httpClient.get<ApiResponseGeneric<RoutesResponse>>(
    'security/routes',
    params,
  );

  return response.data;
};

const addRoute = async (data: RouteForm) => {
  const response = await httpClient.post<ApiPostResponse<null>>(
    'security/routes',
    data,
  );
  return response;
};

const editRoute = async (id: string, data: RouteForm) => {
  const response = await httpClient.put<ApiPostResponse<null>>(
    `security/routes/${id}`,
    data,
  );
  return response;
};

const toggleRoute = async (id: string) => {
  const response = await httpClient.patch<ApiPostResponse<null>>(
    `security/routes/${id}`,
  );
  return response;
};

const getRoute = async (id: string) => {
  const response = await httpClient.get<ApiPostResponse<RouteResponseById>>(
    `security/routes/${id}`,
  );
  return response.data;
};

const getPermissions = async (
  params: paginateParams & PermissionsFilterParams,
): Promise<ApiResponseGeneric<PermissionsResponse>> => {
  const response = await httpClient.get<
    ApiResponseGeneric<PermissionsResponse>
  >('security/permissions', params);
  return response.data;
};

const postPermission = async (data: PermissionForm) => {
  const response = await httpClient.post<ApiPostResponse<null>>(
    'security/permissions',
    data,
  );
  return response;
};

const putPermission = async (id: string, data: PermissionForm) => {
  const response = await httpClient.put<ApiPostResponse<null>>(
    `security/permissions/${id}`,
    data,
  );
  return response;
};

const togglePermission = async (id: string) => {
  const response = await httpClient.patch<ApiPostResponse<null>>(
    `security/permissions/${id}`,
  );
  return response;
};

const getCategoryPermissions = async (
  params?: paginateParams & ParamsFilter,
): Promise<ApiResponseGeneric<CategoryPermissionsResponse>> => {
  const response = await httpClient.get<
    ApiResponseGeneric<CategoryPermissionsResponse>
  >('security/category-permissions', params);
  return response.data;
};

const postCategoryPermission = async (data: CategoryPermissionForm) => {
  const response = await httpClient.post<ApiPostResponse<null>>(
    'security/category-permissions',
    data,
  );
  return response;
};

const putCategoryPermission = async (
  id: string,
  data: CategoryPermissionForm,
) => {
  const response = await httpClient.put<ApiPostResponse<null>>(
    `security/category-permissions/${id}`,
    data,
  );
  return response;
};

const toggleCategoryPermission = async (id: string) => {
  const response = await httpClient.patch<ApiPostResponse<null>>(
    `security/category-permissions/${id}`,
  );
  return response;
};

const getRole = async (
  params: paginateParams & RolesFilterParams,
): Promise<ApiResponseGeneric<RoleResponse>> => {
  const response = await httpClient.get<ApiResponseGeneric<RoleResponse>>(
    'security/role',
    params,
  );
  return response.data;
};

const postRole = async (data: RoleForm) => {
  const response = await httpClient.post<ApiPostResponse<null>>(
    'security/role',
    data,
  );
  return response;
};

const putRole = async (id: string, data: RoleForm) => {
  const response = await httpClient.put<ApiPostResponse<null>>(
    `security/role/${id}`,
    data,
  );
  return response;
};

const toggleRole = async (id: string) => {
  const response = await httpClient.patch<ApiPostResponse<null>>(
    `security/role/${id}`,
  );
  return response;
};

const getRol = async (id: string) => {
  const response = await httpClient.get<ApiPostResponse<RoleResponse>>(
    `security/role/${id}`,
  );
  return response.data;
};

const getUsers = async (
  params: paginateParams & UsersFilterParams,
): Promise<ApiResponseGeneric<UsersResponse>> => {
  const response = await httpClient.get<ApiResponseGeneric<UsersResponse>>(
    'identity/users',
    params,
  );
  return response.data;
};

const getUserRoleById = async (
  id: string,
): Promise<ApiPostResponse<UserRoleByIdResponse>> => {
  const response = await httpClient.get<ApiPostResponse<UserRoleByIdResponse>>(
    `security/user-role/${id}`,
  );
  return response.data;
};

const putUserRole = async (id: string, data: UserRoleUpdateForm) => {
  const response = await httpClient.put<ApiPostResponse<null>>(
    `security/user-role/${id}`,
    data,
  );
  return response;
};

const getAuditLogs = async (
  params: AuditLogsQueryParams,
): Promise<ApiResponseGeneric<AuditLogResponse>> => {
  const response = await httpClient.get<ApiResponseGeneric<AuditLogResponse>>(
    'audit/logs',
    params,
  );
  return response.data;
};

const getProviderStorages = async (
  params: ProviderStorageQueryParams,
): Promise<ApiResponseGeneric<ProviderStorageResponse>> => {
  const response = await httpClient.get<
    ApiResponseGeneric<ProviderStorageResponse>
  >('storage/provider-storages', params);
  return response.data;
};

const getProviderStorageById = async (
  id: string,
): Promise<ApiPostResponse<ProviderStorageResponse>> => {
  const response = await httpClient.get<
    ApiPostResponse<ProviderStorageResponse>
  >(`storage/provider-storages/${id}`);
  return response.data;
};

const postProviderStorage = async (data: ProviderStorageForm) => {
  const response = await httpClient.post<ApiPostResponse<null>>(
    'storage/provider-storages',
    data,
  );
  return response;
};

const putProviderStorage = async (id: string, data: ProviderStorageForm) => {
  const response = await httpClient.put<ApiPostResponse<null>>(
    `storage/provider-storages/${id}`,
    data,
  );
  return response;
};

const deleteProviderStorage = async (id: string) => {
  const response = await httpClient.delete<ApiPostResponse<null>>(
    `storage/provider-storages/${id}`,
  );
  return response;
};

const getStorageFiles = async (
  params: StorageFilesQueryParams,
): Promise<ApiResponseGeneric<StorageFileResponse>> => {
  const response = await httpClient.get<
    ApiResponseGeneric<StorageFileResponse>
  >('storage/storage-files', params);
  return response.data;
};

const uploadStorageFile = async (
  file: File,
  params?: UploadStorageFileParams,
) => {
  const formData = new FormData();
  formData.append('content_file', file);
  const response = await httpClient.post<ApiPostResponse<StorageFileResponse>>(
    'storage/storage-files',
    formData,
    { params },
  );
  return response;
};

export default {
  getAllRoutes,
  getAllRoutesWithOutPaginate,
  addRoute,
  editRoute,
  toggleRoute,
  getPermissions,
  postPermission,
  putPermission,
  togglePermission,
  getCategoryPermissions,
  postCategoryPermission,
  putCategoryPermission,
  toggleCategoryPermission,
  getRole,
  postRole,
  putRole,
  toggleRole,
  getRoute,
  getRol,
  getUsers,
  getUserRoleById,
  putUserRole,
  getAuditLogs,
  getProviderStorages,
  getProviderStorageById,
  postProviderStorage,
  putProviderStorage,
  deleteProviderStorage,
  getStorageFiles,
  uploadStorageFile,
};

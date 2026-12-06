import type { ApiPostResponse } from '@/core/services/apiPostResponse.interface';
import type { ApiResponseGeneric } from '@/core/services/interfaces/apiResponseGeneric.interface';
import { httpClient } from '@/core/utils/httpClient';

import type {
  CreateTemplateCategoryPayload,
  CreateTemplatePayload,
  GetTemplateCategoriesQueryParams,
  GetTemplatesQueryParams,
  GetTemplateVersionsQueryParams,
  RollbackTemplatePayload,
  TemplateCategoryItem,
  TemplateItem,
  TemplateVersionItem,
  TestTemplateEmailPayload,
  UpdateTemplateCategoryPayload,
  UpdateTemplatePayload,
} from '../interfaces/templates/template.interface';

const getTemplates = async (
  params: GetTemplatesQueryParams,
): Promise<ApiResponseGeneric<TemplateItem>> => {
  const response = await httpClient.get<ApiResponseGeneric<TemplateItem>>(
    'templates',
    params,
  );
  return response.data;
};

const getTemplateById = async (
  id: string,
): Promise<ApiPostResponse<TemplateItem>> => {
  const response = await httpClient.get<ApiPostResponse<TemplateItem>>(
    `templates/${id}`,
  );
  return response.data;
};

const createTemplate = async (payload: CreateTemplatePayload) => {
  const response = await httpClient.post<ApiPostResponse<TemplateItem>>(
    'templates',
    payload,
  );
  return response;
};

const updateTemplate = async (id: string, payload: UpdateTemplatePayload) => {
  const response = await httpClient.put<ApiPostResponse<TemplateItem>>(
    `templates/${id}`,
    payload,
  );
  return response;
};

const restoreTemplateDefault = async (id: string) => {
  const response = await httpClient.post<ApiPostResponse<TemplateItem>>(
    `templates/${id}/restore-default`,
  );
  return response;
};

const getTemplateVersions = async (
  id: string,
  params: GetTemplateVersionsQueryParams,
): Promise<ApiResponseGeneric<TemplateVersionItem>> => {
  const response = await httpClient.get<
    ApiResponseGeneric<TemplateVersionItem>
  >(`templates/${id}/versions`, params);
  return response.data;
};

const rollbackTemplateVersion = async (
  id: string,
  versionId: string,
  payload: RollbackTemplatePayload = {},
) => {
  const response = await httpClient.post<ApiPostResponse<TemplateItem>>(
    `templates/${id}/rollback/${versionId}`,
    payload,
  );
  return response;
};

const toggleTemplateStatus = async (id: string) => {
  const response = await httpClient.patch<ApiPostResponse<TemplateItem>>(
    `templates/${id}/toggle`,
  );
  return response;
};

const sendTestTemplateEmail = async (
  id: string,
  payload: TestTemplateEmailPayload,
) => {
  const response = await httpClient.post<ApiPostResponse<null>>(
    `templates/${id}/test-email`,
    payload,
  );
  return response;
};

const getTemplateCategories = async (
  params?: GetTemplateCategoriesQueryParams,
): Promise<ApiPostResponse<TemplateCategoryItem[]>> => {
  const response = await httpClient.get<
    ApiPostResponse<TemplateCategoryItem[]>
  >('template-categories', params);
  return response.data;
};

const createTemplateCategory = async (
  payload: CreateTemplateCategoryPayload,
) => {
  const response = await httpClient.post<ApiPostResponse<TemplateCategoryItem>>(
    'template-categories',
    payload,
  );
  return response;
};

const updateTemplateCategory = async (
  id: string,
  payload: UpdateTemplateCategoryPayload,
) => {
  const response = await httpClient.put<ApiPostResponse<TemplateCategoryItem>>(
    `template-categories/${id}`,
    payload,
  );
  return response;
};

export default {
  getTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  restoreTemplateDefault,
  getTemplateVersions,
  rollbackTemplateVersion,
  toggleTemplateStatus,
  sendTestTemplateEmail,
  getTemplateCategories,
  createTemplateCategory,
  updateTemplateCategory,
};

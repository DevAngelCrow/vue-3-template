import type { paginateParams } from '@/core/services/interfaces/params.paginate.interface';

export type TemplateEditorType = 'VISUAL_EMAIL' | 'HTML_CODE';

export interface TemplateItem {
  id: string;
  id_category: string;
  category_code: string;
  category_name: string;
  editor_type: TemplateEditorType | string;
  code: string;
  name: string;
  description: string | null;
  subject: string | null;
  html_content: string | null;
  design_json: Record<string, unknown> | null;
  default_html: string | null;
  required_variables: string[];
  optional_variables: string[];
  is_system: boolean;
  is_customized: boolean;
  current_version: number;
  active: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface TemplateVersionItem {
  id: string;
  id_template: string;
  version_number: number;
  subject: string | null;
  html_content: string;
  design_json: Record<string, unknown> | null;
  change_note: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
}

export interface TemplateCategoryItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  editor_type: TemplateEditorType | string;
  active: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface GetTemplatesQueryParams extends paginateParams {
  filter_name?: string;
  category_code?: string;
  is_customized?: boolean;
  status?: boolean;
}

export type GetTemplateVersionsQueryParams = paginateParams;

export interface GetTemplateCategoriesQueryParams {
  status?: boolean;
}

export interface CreateTemplatePayload {
  id_category: string;
  code: string;
  name: string;
  description?: string | null;
  subject?: string | null;
  html_content: string;
  design_json?: Record<string, unknown> | null;
  required_variables?: string[];
  optional_variables?: string[];
  change_note?: string | null;
}

export interface UpdateTemplatePayload {
  name?: string;
  description?: string | null;
  subject?: string | null;
  html_content: string;
  design_json?: Record<string, unknown> | null;
  change_note?: string | null;
}

export interface RollbackTemplatePayload {
  change_note?: string | null;
}

export interface TestTemplateEmailPayload {
  to_email: string;
  subject?: string | null;
  html_content?: string | null;
}

export interface CreateTemplateCategoryPayload {
  code: string;
  name: string;
  description?: string | null;
  editor_type: TemplateEditorType;
}

export interface UpdateTemplateCategoryPayload {
  name?: string;
  description?: string | null;
  active?: boolean;
}

import { computed, reactive, ref, watch } from 'vue';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/vue-query';

import type { TableHeaders } from '@/core/interfaces';
import { useAlertStore } from '@/core/store';
import { FormatDate } from '@/core/utils/dates';
import { debounce } from '@/core/utils/debounceFunction';
import { createQueryKeys } from '@/core/utils/queryKeys';

import type {
  CreateTemplatePayload,
  RollbackTemplatePayload,
  TemplateCategoryItem,
  TemplateItem,
  TestTemplateEmailPayload,
  UpdateTemplatePayload,
} from '../interfaces/templates/template.interface';
import templateServices from '../services/template.services';

export type FilterTemplatesType = {
  filter_name?: string;
  category_code?: string;
  is_customized?: boolean | 'Todos';
  status?: boolean | 'Todos';
};

export const templateKeys = createQueryKeys<
  FilterTemplatesType & { page?: number; per_page?: number }
>('admin-templates');

export const templateCategoriesCatalogKeys = createQueryKeys<{
  status?: boolean;
}>('admin-template-categories');

export const templateVersionKeys = createQueryKeys<{
  templateId: string;
  page?: number;
  per_page?: number;
}>('admin-template-versions');

export function useTemplates() {
  const queryClient = useQueryClient();
  const alert = useAlertStore();

  const headers = ref<TableHeaders[]>([
    {
      field: 'code',
      header: 'Código',
      sortable: false,
      alignHeaders: 'start',
      alignItems: 'start',
    },
    {
      field: 'name',
      header: 'Nombre',
      sortable: false,
      alignHeaders: 'start',
      alignItems: 'start',
    },
    {
      field: 'category_name',
      header: 'Categoría',
      sortable: false,
      alignHeaders: 'start',
      alignItems: 'start',
    },
    {
      field: 'is_customized',
      header: 'Origen',
      sortable: false,
      alignHeaders: 'center',
      alignItems: 'center',
    },
    {
      field: 'current_version',
      header: 'Versión',
      sortable: false,
      alignHeaders: 'center',
      alignItems: 'center',
    },
    {
      field: 'active',
      header: 'Estado',
      sortable: false,
      alignHeaders: 'center',
      alignItems: 'center',
    },
    {
      field: 'updated_at',
      header: 'Actualización',
      sortable: false,
      alignHeaders: 'start',
      alignItems: 'start',
    },
    {
      field: 'acciones',
      header: 'Acciones',
      sortable: false,
      alignHeaders: 'center',
      alignItems: 'center',
    },
  ]);

  const pagination = reactive({
    page: 1,
    per_page: 10,
    total_items: 0,
  });

  const filter = reactive<FilterTemplatesType>({
    filter_name: undefined,
    category_code: undefined,
    is_customized: undefined,
    status: undefined,
  });

  const appliedFilter = reactive<FilterTemplatesType>({
    filter_name: undefined,
    category_code: undefined,
    is_customized: undefined,
    status: undefined,
  });

  const { data: categoriesCatalogData } = useQuery({
    queryKey: templateCategoriesCatalogKeys.list({ status: true }),
    queryFn: async () => {
      const response = await templateServices.getTemplateCategories({
        status: true,
      });
      return response.data ?? [];
    },
  });

  const categoryOptions = computed<TemplateCategoryItem[]>(
    () => categoriesCatalogData.value ?? [],
  );

  const {
    data: templatesQueryResult,
    isPending,
    isFetching,
    refetch: refetchTemplates,
  } = useQuery({
    queryKey: computed(() =>
      templateKeys.list({
        page: pagination.page,
        per_page: pagination.per_page,
        filter_name: appliedFilter.filter_name || undefined,
        category_code: appliedFilter.category_code || undefined,
        is_customized:
          appliedFilter.is_customized === 'Todos'
            ? undefined
            : appliedFilter.is_customized,
        status:
          appliedFilter.status === 'Todos' ? undefined : appliedFilter.status,
      }),
    ),
    queryFn: async () => {
      const response = await templateServices.getTemplates({
        page: pagination.page,
        per_page: pagination.per_page,
        filter_name: appliedFilter.filter_name || undefined,
        category_code: appliedFilter.category_code || undefined,
        is_customized:
          appliedFilter.is_customized === 'Todos'
            ? undefined
            : appliedFilter.is_customized,
        status:
          appliedFilter.status === 'Todos' ? undefined : appliedFilter.status,
      });
      if (response.statusCode === 200) {
        return response;
      }
      return null;
    },
    placeholderData: keepPreviousData,
  });

  watch(
    () => templatesQueryResult.value,
    newData => {
      if (newData) {
        pagination.total_items = newData.meta.total_items ?? 0;
      }
    },
    { immediate: true },
  );

  const templates = computed<TemplateItem[]>(
    () => templatesQueryResult.value?.data ?? [],
  );

  const createMutation = useMutation({
    mutationFn: (payload: CreateTemplatePayload) =>
      templateServices.createTemplate(payload),
    onSuccess: response => {
      queryClient.invalidateQueries({ queryKey: templateKeys.all });
      alert.showAlert({
        type: 'success',
        title: response.data.message || 'Plantilla creada exitosamente',
        show: true,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateTemplatePayload;
    }) => templateServices.updateTemplate(id, payload),
    onSuccess: (response, variables) => {
      queryClient.invalidateQueries({ queryKey: templateKeys.all });
      queryClient.invalidateQueries({
        queryKey: templateKeys.detail(variables.id),
      });
      queryClient.invalidateQueries({ queryKey: templateVersionKeys.all });
      alert.showAlert({
        type: 'success',
        title: response.data.message || 'Plantilla actualizada exitosamente',
        show: true,
      });
    },
  });

  const restoreDefaultMutation = useMutation({
    mutationFn: (id: string) => templateServices.restoreTemplateDefault(id),
    onSuccess: (response, id) => {
      queryClient.invalidateQueries({ queryKey: templateKeys.all });
      queryClient.invalidateQueries({ queryKey: templateKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: templateVersionKeys.all });
      alert.showAlert({
        type: 'success',
        title:
          response.data.message ||
          'Plantilla restaurada a la versión por defecto',
        show: true,
      });
    },
  });

  const rollbackMutation = useMutation({
    mutationFn: ({
      id,
      versionId,
      payload,
    }: {
      id: string;
      versionId: string;
      payload?: RollbackTemplatePayload;
    }) => templateServices.rollbackTemplateVersion(id, versionId, payload),
    onSuccess: (response, variables) => {
      queryClient.invalidateQueries({ queryKey: templateKeys.all });
      queryClient.invalidateQueries({
        queryKey: templateKeys.detail(variables.id),
      });
      queryClient.invalidateQueries({ queryKey: templateVersionKeys.all });
      alert.showAlert({
        type: 'success',
        title:
          response.data.message || 'Rollback de plantilla aplicado con éxito',
        show: true,
      });
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (id: string) => templateServices.toggleTemplateStatus(id),
    onSuccess: (response, id) => {
      queryClient.invalidateQueries({ queryKey: templateKeys.all });
      queryClient.invalidateQueries({ queryKey: templateKeys.detail(id) });
      alert.showAlert({
        type: 'success',
        title: response.data.message || 'Estado actualizado exitosamente',
        show: true,
      });
    },
  });

  const sendTestEmailMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: TestTemplateEmailPayload;
    }) => templateServices.sendTestTemplateEmail(id, payload),
    onSuccess: response => {
      alert.showAlert({
        type: 'success',
        title: response.data.message || 'Correo de prueba enviado exitosamente',
        show: true,
      });
    },
  });

  const findTemplates = (value?: FilterTemplatesType) => {
    pagination.page = 1;
    const target =
      value && typeof value === 'object' && !('target' in value)
        ? value
        : filter;
    appliedFilter.filter_name =
      (target?.filter_name ?? filter.filter_name) || undefined;
    appliedFilter.category_code =
      (target?.category_code ?? filter.category_code) || undefined;
    appliedFilter.is_customized = target?.is_customized ?? filter.is_customized;
    appliedFilter.status = target?.status ?? filter.status;
  };

  const cleanSearch = () => {
    filter.filter_name = undefined;
    filter.category_code = undefined;
    filter.is_customized = undefined;
    filter.status = undefined;
    appliedFilter.filter_name = undefined;
    appliedFilter.category_code = undefined;
    appliedFilter.is_customized = undefined;
    appliedFilter.status = undefined;
    pagination.page = 1;
  };

  const debouncedFindTemplates = debounce(findTemplates, 500);
  const debouncedCleanSearch = debounce(cleanSearch, 500);

  const formatDate = (value: string | null | undefined): string =>
    FormatDate(value, 'DD/MM/YYYY HH:mm') ?? '—';

  return {
    headers,
    pagination,
    filter,
    appliedFilter,
    templates,
    categoryOptions,
    isPending,
    isFetching,
    refetchTemplates,
    createMutation,
    updateMutation,
    restoreDefaultMutation,
    rollbackMutation,
    toggleStatusMutation,
    sendTestEmailMutation,
    findTemplates,
    cleanSearch,
    debouncedFindTemplates,
    debouncedCleanSearch,
    formatDate,
  };
}

export type UseTemplatesReturn = ReturnType<typeof useTemplates>;

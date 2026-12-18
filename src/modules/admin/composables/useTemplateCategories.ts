import { computed, reactive, ref } from 'vue';
import { useForm } from 'vee-validate';
import * as yup from 'yup';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';

import type { TableHeaders } from '@/core/interfaces';
import { useAlertStore } from '@/core/store';
import { debounce } from '@/core/utils/debounceFunction';

import type {
  CreateTemplateCategoryPayload,
  TemplateCategoryItem,
  TemplateEditorType,
  UpdateTemplateCategoryPayload,
} from '../interfaces/templates/template.interface';
import templateServices from '../services/template.services';
import { templateCategoriesCatalogKeys } from './useTemplates';

export interface TemplateCategoryFormValues {
  id?: string;
  code: string;
  name: string;
  description: string;
  editor_type: TemplateEditorType;
  active: boolean;
}

export type FilterTemplateCategoryType = {
  status?: boolean | 'Todos';
};

export function useTemplateCategories() {
  const queryClient = useQueryClient();
  const alert = useAlertStore();

  const { errors, defineField, handleSubmit, resetForm, setValues } =
    useForm<TemplateCategoryFormValues>({
      initialValues: {
        id: undefined,
        code: '',
        name: '',
        description: '',
        editor_type: 'VISUAL_EMAIL',
        active: true,
      },
      validationSchema: yup.object({
        id: yup.string().optional(),
        code: yup
          .string()
          .required('El código es obligatorio')
          .max(50, 'Máximo 50 caracteres')
          .matches(
            /^[A-Z][A-Z0-9_]*$/,
            'Debe estar en formato UPPER_SNAKE_CASE (ej. EMAIL, MARKETING_EMAIL)',
          ),
        name: yup
          .string()
          .required('El nombre es obligatorio')
          .min(2, 'Mínimo 2 caracteres')
          .max(100, 'Máximo 100 caracteres'),
        description: yup.string().max(255, 'Máximo 255 caracteres').default(''),
        editor_type: yup
          .string()
          .oneOf(['VISUAL_EMAIL', 'HTML_CODE'], 'Tipo de editor inválido')
          .required('El tipo de editor es obligatorio'),
        active: yup.boolean().default(true),
      }),
    });

  const [code, codeAttrs] = defineField('code');
  const [name, nameAttrs] = defineField('name');
  const [description, descriptionAttrs] = defineField('description');
  const [editorType, editorTypeAttrs] = defineField('editor_type');
  const [active, activeAttrs] = defineField('active');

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
      field: 'description',
      header: 'Descripción',
      sortable: false,
      alignHeaders: 'start',
      alignItems: 'start',
    },
    {
      field: 'editor_type',
      header: 'Tipo de editor',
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
      field: 'acciones',
      header: 'Acciones',
      sortable: false,
      alignHeaders: 'center',
      alignItems: 'center',
    },
  ]);

  const filter = reactive<FilterTemplateCategoryType>({
    status: undefined,
  });

  const appliedFilter = reactive<FilterTemplateCategoryType>({
    status: undefined,
  });

  const {
    data: categoriesData,
    isPending,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: computed(() =>
      templateCategoriesCatalogKeys.list({
        status:
          appliedFilter.status === 'Todos' ? undefined : appliedFilter.status,
      }),
    ),
    queryFn: async () => {
      const response = await templateServices.getTemplateCategories({
        status:
          appliedFilter.status === 'Todos' ? undefined : appliedFilter.status,
      });
      return response.data ?? [];
    },
  });

  const categories = computed<TemplateCategoryItem[]>(
    () => categoriesData.value ?? [],
  );

  const addMutation = useMutation({
    mutationFn: (payload: CreateTemplateCategoryPayload) =>
      templateServices.createTemplateCategory(payload),
    onSuccess: response => {
      queryClient.invalidateQueries({
        queryKey: templateCategoriesCatalogKeys.all,
      });
      alert.showAlert({
        type: 'success',
        title: response.data.message || 'Categoría creada exitosamente',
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
      payload: UpdateTemplateCategoryPayload;
    }) => templateServices.updateTemplateCategory(id, payload),
    onSuccess: response => {
      queryClient.invalidateQueries({
        queryKey: templateCategoriesCatalogKeys.all,
      });
      alert.showAlert({
        type: 'success',
        title: response.data.message || 'Categoría actualizada exitosamente',
        show: true,
      });
    },
  });

  const setCategoryItem = (item: TemplateCategoryItem) => {
    setValues({
      id: item.id,
      code: item.code,
      name: item.name,
      description: item.description ?? '',
      editor_type:
        item.editor_type === 'HTML_CODE' ? 'HTML_CODE' : 'VISUAL_EMAIL',
      active: item.active,
    });
  };

  const applyFilter = () => {
    appliedFilter.status = filter.status;
  };

  const cleanSearch = () => {
    filter.status = undefined;
    appliedFilter.status = undefined;
  };

  const debouncedFind = debounce(applyFilter, 400);
  const debouncedClean = debounce(cleanSearch, 400);

  return {
    code,
    codeAttrs,
    name,
    nameAttrs,
    description,
    descriptionAttrs,
    editorType,
    editorTypeAttrs,
    active,
    activeAttrs,
    errors,
    handleSubmit,
    resetForm,
    setValues,
    setCategoryItem,
    headers,
    filter,
    categories,
    isPending,
    isFetching,
    refetch,
    addMutation,
    updateMutation,
    debouncedFind,
    debouncedClean,
  };
}

export type UseTemplateCategoriesReturn = ReturnType<
  typeof useTemplateCategories
>;

<template>
  <div class="py-5 px-5 h-full max-h-full flex items-start justify-center">
    <section
      id="template_editor_content"
      class="w-full xl:w-[94%] flex flex-col gap-5"
    >
      <!-- Header y acciones -->
      <div
        class="flex flex-col md:flex-row md:items-center md:justify-between gap-3 w-full"
      >
        <div class="flex flex-col gap-1">
          <AppTitle :title="pageTitle" class="w-full md:w-auto text-left" />
          <div
            v-if="isEditMode && loadedTemplate"
            class="flex flex-wrap items-center gap-2"
          >
            <AppChip
              :label="loadedTemplate.code"
              severity="contrast"
              size="small"
            />
            <AppChip
              :label="
                loadedTemplate.is_customized
                  ? 'Personalizada'
                  : 'Default sistema'
              "
              :severity="loadedTemplate.is_customized ? 'info' : 'secondary'"
              size="small"
            />
            <AppChip
              :label="`v${loadedTemplate.current_version}`"
              severity="primary"
              size="small"
            />
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            outlined
            icon="pi pi-arrow-left"
            label="Volver"
            @click="router.push({ name: 'templates' })"
          />
          <Button
            v-if="isEditMode"
            type="button"
            outlined
            icon="pi pi-history"
            label="Versiones"
            @click="versionsModalOpen = true"
          />
          <Button
            v-if="isEditMode && activeEditorType === 'VISUAL_EMAIL'"
            type="button"
            outlined
            severity="info"
            icon="pi pi-envelope"
            label="Enviar correo de prueba"
            @click="openTestEmailModal"
          />
          <Button
            v-if="
              isEditMode &&
              loadedTemplate?.is_system &&
              loadedTemplate?.is_customized
            "
            type="button"
            outlined
            severity="warn"
            icon="pi pi-refresh"
            label="Restaurar default"
            @click="confirmRestoreDefault"
          />
          <Button
            type="button"
            icon="pi pi-save"
            :label="isEditMode ? 'Guardar nueva versión' : 'Crear plantilla'"
            :loading="isSaving"
            @click="onSubmit"
          />
        </div>
      </div>

      <AppSkeleton :loading="isLoadingDetail" variant="card">
        <div class="flex flex-col gap-5">
          <!-- Metadatos -->
          <div
            class="rounded-lg border border-surface-200 bg-surface-0 p-5 shadow-2xs"
          >
            <h4 class="text-base font-bold text-surface-900 mb-4">
              Información de la plantilla
            </h4>
            <form
              class="grid grid-cols-1 items-start gap-x-4 gap-y-5 sm:grid-cols-2 md:grid-cols-6"
              @submit.prevent="onSubmit"
            >
              <AppSelect
                v-model="idCategory"
                v-bind="idCategoryAttrs"
                label="Categoría*"
                :options="categoryOptions"
                option-label="name"
                option-value="id"
                :error-messages="errors.id_category"
                :disabled="isEditMode"
                :readonly="isEditMode"
                class="md:col-span-2"
              />

              <AppInputText
                v-model="code"
                v-bind="codeAttrs"
                label="Código (UPPER_SNAKE_CASE)*"
                placeholder="Ej. WELCOME_EMAIL"
                :error-messages="errors.code"
                :disabled="isEditMode"
                :readonly="isEditMode"
                maxlength="80"
                class="md:col-span-2"
              />

              <AppInputText
                v-model="name"
                v-bind="nameAttrs"
                label="Nombre*"
                placeholder="Ej. Correo de bienvenida"
                :error-messages="errors.name"
                maxlength="150"
                class="md:col-span-2"
              />

              <AppInputText
                v-if="activeEditorType === 'VISUAL_EMAIL'"
                v-model="subject"
                v-bind="subjectAttrs"
                label="Asunto del correo (Subject)*"
                placeholder="Ej. Bienvenido a {{APP_NAME}}"
                :error-messages="errors.subject"
                maxlength="255"
                class="md:col-span-3"
              />

              <AppInputText
                v-model="description"
                v-bind="descriptionAttrs"
                label="Descripción"
                placeholder="Descripción breve de uso..."
                :error-messages="errors.description"
                maxlength="255"
                :class="
                  activeEditorType === 'VISUAL_EMAIL'
                    ? 'md:col-span-3'
                    : 'md:col-span-6'
                "
              />

              <AppInputText
                v-model="changeNote"
                v-bind="changeNoteAttrs"
                label="Nota de cambio de versión"
                placeholder="Ej. Ajuste de encabezado corporativo"
                :error-messages="errors.change_note"
                maxlength="255"
                :class="isEditMode ? 'md:col-span-6' : 'md:col-span-2'"
              />

              <AppInputText
                v-if="!isEditMode"
                v-model="requiredVarsInput"
                label="Variables obligatorias (separadas por coma)"
                placeholder="Ej. USER_NAME, ACTION_URL"
                class="md:col-span-2"
              />

              <AppInputText
                v-if="!isEditMode"
                v-model="optionalVarsInput"
                label="Variables opcionales (separadas por coma)"
                placeholder="Ej. APP_NAME, CURRENT_YEAR"
                class="md:col-span-2"
              />
            </form>
          </div>

          <!-- Errores globales de contenido -->
          <Message
            v-if="contentValidationError"
            severity="error"
            :closable="false"
          >
            {{ contentValidationError }}
          </Message>

          <!-- Editor diferenciado (Lazy Loaded) -->
          <div
            class="rounded-lg border border-surface-200 bg-surface-0 p-5 shadow-2xs"
          >
            <Suspense>
              <template #default>
                <EmailVisualEditor
                  v-if="activeEditorType === 'VISUAL_EMAIL'"
                  ref="visualEditorRef"
                  v-model:html-content="htmlContent"
                  v-model:design-json="designJson"
                  :required-variables="effectiveRequiredVariables"
                  :optional-variables="effectiveOptionalVariables"
                  :default-html="loadedTemplate?.default_html ?? null"
                  @load-default="loadDefaultBase"
                />
                <HtmlCodeEditor
                  v-else
                  v-model="htmlContent"
                  :required-variables="effectiveRequiredVariables"
                  :optional-variables="effectiveOptionalVariables"
                  :default-html="loadedTemplate?.default_html ?? null"
                  :template-code="code"
                  @load-default="loadDefaultBase"
                />
              </template>
              <template #fallback>
                <AppSkeleton :loading="true" variant="card" />
              </template>
            </Suspense>
          </div>
        </div>
      </AppSkeleton>
    </section>

    <TemplateVersionsModal
      :show="versionsModalOpen"
      :template-id="templateId"
      :template-name="loadedTemplate?.name"
      :template-code="loadedTemplate?.code"
      @close="versionsModalOpen = false"
      @rolled-back="handleAfterMutationReload"
    />

    <TestTemplateEmailModal
      :show="testEmailModalOpen"
      :template-id="templateId"
      :subject="subject"
      :html-content="htmlContent"
      @close="testEmailModalOpen = false"
    />

    <ConfirmDialog />
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuery } from '@tanstack/vue-query';
import { Button, ConfirmDialog, Message } from 'primevue';
import { useConfirm } from 'primevue/useconfirm';
import { useForm } from 'vee-validate';
import * as yup from 'yup';

import { useAlertStore } from '@/core/store';

import TemplateVersionsModal from '../components/templates/TemplateVersionsModal.vue';
import TestTemplateEmailModal from '../components/templates/TestTemplateEmailModal.vue';
import { templateKeys, useTemplates } from '../composables/useTemplates';
import type { TemplateEditorType } from '../interfaces/templates/template.interface';
import templateServices from '../services/template.services';
import {
  checkDocsLoginIntegrity,
  findInvalidEmailImageSources,
  getMissingRequiredVariables,
  hasScriptTag,
} from '../utils/templateValidation';

const EmailVisualEditor = defineAsyncComponent(
  () => import('../components/templates/EmailVisualEditor.vue'),
);
const HtmlCodeEditor = defineAsyncComponent(
  () => import('../components/templates/HtmlCodeEditor.vue'),
);

interface TemplateFormFields {
  id_category: string;
  code: string;
  name: string;
  description: string;
  subject: string;
  change_note: string;
}

const route = useRoute();
const router = useRouter();
const confirm = useConfirm();
const alert = useAlertStore();

const {
  categoryOptions,
  createMutation,
  updateMutation,
  restoreDefaultMutation,
} = useTemplates();

const templateId = computed(() =>
  typeof route.params.id === 'string' && route.params.id.length > 0
    ? route.params.id
    : null,
);
const isEditMode = computed(() => Boolean(templateId.value));

const htmlContent = ref('');
const designJson = ref<Record<string, unknown> | null>(null);
const requiredVarsInput = ref('');
const optionalVarsInput = ref('');
const contentValidationError = ref('');
const versionsModalOpen = ref(false);
const testEmailModalOpen = ref(false);

const visualEditorRef = ref<{
  forceSync: () => void;
  loadIntoEditor: (
    html: string,
    design: Record<string, unknown> | null | undefined,
  ) => void;
} | null>(null);

const { errors, defineField, handleSubmit, setValues } =
  useForm<TemplateFormFields>({
    initialValues: {
      id_category: '',
      code: '',
      name: '',
      description: '',
      subject: '',
      change_note: '',
    },
    validationSchema: yup.object({
      id_category: yup.string().required('Selecciona una categoría'),
      code: yup
        .string()
        .required('El código es obligatorio')
        .max(80, 'Máximo 80 caracteres')
        .matches(
          /^[A-Z][A-Z0-9_]*$/,
          'Debe usar formato UPPER_SNAKE_CASE (ej. WELCOME_EMAIL)',
        ),
      name: yup
        .string()
        .required('El nombre es obligatorio')
        .max(150, 'Máximo 150 caracteres'),
      description: yup.string().max(255, 'Máximo 255 caracteres').default(''),
      subject: yup.string().max(255, 'Máximo 255 caracteres').default(''),
      change_note: yup.string().max(255, 'Máximo 255 caracteres').default(''),
    }),
  });

const [idCategory, idCategoryAttrs] = defineField('id_category');
const [code, codeAttrs] = defineField('code');
const [name, nameAttrs] = defineField('name');
const [description, descriptionAttrs] = defineField('description');
const [subject, subjectAttrs] = defineField('subject');
const [changeNote, changeNoteAttrs] = defineField('change_note');

const {
  data: templateDetail,
  isFetching: isFetchingDetail,
  refetch: refetchDetail,
} = useQuery({
  queryKey: computed(() => templateKeys.detail(templateId.value ?? 'new')),
  enabled: isEditMode,
  queryFn: async () => {
    const response = await templateServices.getTemplateById(templateId.value!);
    return response.data;
  },
});

const loadedTemplate = computed(() => templateDetail.value ?? null);
const isLoadingDetail = computed(
  () => isEditMode.value && isFetchingDetail.value && !loadedTemplate.value,
);

const selectedCategory = computed(() =>
  categoryOptions.value.find(c => c.id === idCategory.value),
);

const activeEditorType = computed<TemplateEditorType>(() => {
  if (loadedTemplate.value?.editor_type === 'HTML_CODE') return 'HTML_CODE';
  if (loadedTemplate.value?.editor_type === 'VISUAL_EMAIL')
    return 'VISUAL_EMAIL';
  if (selectedCategory.value?.editor_type === 'HTML_CODE') return 'HTML_CODE';
  return 'VISUAL_EMAIL';
});

const parseVarsInput = (raw: string): string[] =>
  raw
    .split(',')
    .map(item => item.trim().toUpperCase())
    .filter(Boolean);

const effectiveRequiredVariables = computed<string[]>(() =>
  isEditMode.value
    ? (loadedTemplate.value?.required_variables ?? [])
    : parseVarsInput(requiredVarsInput.value),
);

const effectiveOptionalVariables = computed<string[]>(() =>
  isEditMode.value
    ? (loadedTemplate.value?.optional_variables ?? [])
    : parseVarsInput(optionalVarsInput.value),
);

const pageTitle = computed(() =>
  isEditMode.value
    ? `Editar plantilla: ${loadedTemplate.value?.name || ''}`
    : 'Nueva plantilla',
);

const isSaving = computed(
  () => createMutation.isPending.value || updateMutation.isPending.value,
);

const hydrateFromTemplate = () => {
  const item = loadedTemplate.value;
  if (!item) return;

  setValues({
    id_category: item.id_category,
    code: item.code,
    name: item.name,
    description: item.description ?? '',
    subject: item.subject ?? '',
    change_note: '',
  });

  const resolvedHtml = item.html_content || item.default_html || '';
  htmlContent.value = resolvedHtml;
  designJson.value = item.design_json ?? null;
  visualEditorRef.value?.loadIntoEditor(resolvedHtml, item.design_json ?? null);
};

watch(
  () => loadedTemplate.value,
  item => {
    if (item) {
      hydrateFromTemplate();
    }
  },
  { immediate: true },
);

watch(
  () => categoryOptions.value,
  options => {
    if (!isEditMode.value && !idCategory.value && options.length > 0) {
      const defaultCategory = options[0];
      if (defaultCategory) {
        idCategory.value = defaultCategory.id;
      }
    }
  },
  { immediate: true },
);

const loadDefaultBase = () => {
  const defaultHtml = loadedTemplate.value?.default_html;
  if (!defaultHtml) return;
  htmlContent.value = defaultHtml;
  designJson.value = null;
  visualEditorRef.value?.loadIntoEditor(defaultHtml, null);
  alert.showAlert({
    type: 'info',
    title: 'Plantilla base cargada en el editor',
    show: true,
  });
};

const validateContentBeforeSubmit = (): boolean => {
  contentValidationError.value = '';
  const html = htmlContent.value.trim();
  if (!html) {
    contentValidationError.value =
      'El contenido HTML de la plantilla no puede estar vacío.';
    return false;
  }

  if (activeEditorType.value === 'VISUAL_EMAIL' && !subject.value?.trim()) {
    contentValidationError.value =
      'El asunto (Subject) es obligatorio para plantillas de correo.';
    return false;
  }

  const missingVars = getMissingRequiredVariables(
    html,
    effectiveRequiredVariables.value,
  );
  if (missingVars.length > 0) {
    contentValidationError.value = `Faltan variables obligatorias: ${missingVars.map(v => `{{${v}}}`).join(', ')}`;
    return false;
  }

  if (activeEditorType.value === 'VISUAL_EMAIL') {
    if (hasScriptTag(html)) {
      contentValidationError.value =
        'Las plantillas de correo no pueden contener etiquetas <script>.';
      return false;
    }
    const invalidImgs = findInvalidEmailImageSources(html);
    if (invalidImgs.length > 0) {
      contentValidationError.value = `Solo se permiten imágenes con URL pública https:// o variables {{...}}. URLs inválidas: ${invalidImgs.join(', ')}`;
      return false;
    }
  }

  if (code.value.trim().toUpperCase() === 'DOCS_LOGIN') {
    const integrity = checkDocsLoginIntegrity(html);
    if (!integrity.valid) {
      const failedLabels = integrity.checks
        .filter(c => !c.ok)
        .map(c => c.label)
        .join(', ');
      contentValidationError.value = `DOCS_LOGIN debe mantener su integridad funcional: ${failedLabels}.`;
      return false;
    }
  }

  return true;
};

const onSubmit = handleSubmit(async values => {
  if (activeEditorType.value === 'VISUAL_EMAIL') {
    visualEditorRef.value?.forceSync();
  }

  if (!validateContentBeforeSubmit()) {
    alert.showAlert({
      type: 'error',
      title: 'Validación de plantilla',
      content: contentValidationError.value,
      show: true,
    });
    return;
  }

  if (isEditMode.value && templateId.value) {
    await updateMutation.mutateAsync({
      id: templateId.value,
      payload: {
        name: values.name.trim(),
        description: values.description?.trim() || null,
        subject:
          activeEditorType.value === 'VISUAL_EMAIL'
            ? values.subject.trim()
            : null,
        html_content: htmlContent.value,
        design_json:
          activeEditorType.value === 'VISUAL_EMAIL' ? designJson.value : null,
        change_note: values.change_note?.trim() || null,
      },
    });
    await refetchDetail();
    return;
  }

  const created = await createMutation.mutateAsync({
    id_category: values.id_category,
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    description: values.description?.trim() || null,
    subject:
      activeEditorType.value === 'VISUAL_EMAIL' ? values.subject.trim() : null,
    html_content: htmlContent.value,
    design_json:
      activeEditorType.value === 'VISUAL_EMAIL' ? designJson.value : null,
    required_variables: effectiveRequiredVariables.value,
    optional_variables: effectiveOptionalVariables.value,
    change_note: values.change_note?.trim() || null,
  });

  const newId = created.data.data?.id;
  if (newId) {
    router.replace({ name: 'template-maintenance', params: { id: newId } });
  } else {
    router.push({ name: 'templates' });
  }
});

const openTestEmailModal = () => {
  visualEditorRef.value?.forceSync();
  testEmailModalOpen.value = true;
};

const handleAfterMutationReload = async () => {
  await refetchDetail();
};

const confirmRestoreDefault = () => {
  if (!templateId.value || !loadedTemplate.value) return;
  confirm.require({
    header: 'Restaurar plantilla default',
    message: `¿Deseas restaurar "${loadedTemplate.value.name}" al HTML original del backend?`,
    icon: 'pi pi-exclamation-triangle',
    rejectLabel: 'Cancelar',
    acceptLabel: 'Restaurar default',
    accept: async () => {
      await restoreDefaultMutation.mutateAsync(templateId.value!);
      await refetchDetail();
    },
  });
};
</script>

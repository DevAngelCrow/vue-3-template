<template>
  <AppModal
    :title="props.modalState.title"
    :show="props.modalState.show"
    :title-btn-cancel="modalButtons.cancelText"
    :title-btn-confirm="modalButtons.confirmText"
    :show-btn-confirm-footer="props.modalState.mode !== 'view'"
    footer-buttons
    show-icon-close
    width="45rem"
    @close-modal="handleClose"
    @confirm-modal="onSubmit"
  >
    <div class="w-full space-y-4 py-2">
      <form
        class="grid grid-cols-1 items-start gap-x-4 gap-y-5 sm:grid-cols-2 md:grid-cols-6"
        @submit.prevent="onSubmit"
      >
        <AppInputText
          v-model="code"
          v-bind="codeAttrs"
          label="Código*"
          placeholder="Ej. EMAIL, DOCS, MARKETING"
          :error-messages="errors.code"
          :readonly="
            props.modalState.isReadonly || props.modalState.mode === 'edit'
          "
          :disabled="props.modalState.mode === 'edit'"
          maxlength="50"
          class="md:col-span-3"
        />

        <AppSelect
          v-model="editorType"
          v-bind="editorTypeAttrs"
          label="Tipo de editor*"
          :options="editorTypeOptions"
          option-label="label"
          option-value="value"
          :error-messages="errors.editor_type"
          :readonly="
            props.modalState.isReadonly || props.modalState.mode === 'edit'
          "
          :disabled="props.modalState.mode === 'edit'"
          class="md:col-span-3"
        />

        <AppInputText
          v-model="name"
          v-bind="nameAttrs"
          label="Nombre*"
          placeholder="Ej. Correos Electrónicos"
          :error-messages="errors.name"
          :readonly="props.modalState.isReadonly"
          maxlength="100"
          class="sm:col-span-2 md:col-span-6"
        />

        <AppInputTextArea
          v-model="description"
          v-bind="descriptionAttrs"
          label="Descripción"
          placeholder="Descripción de la categoría..."
          :error-messages="errors.description"
          :readonly="props.modalState.isReadonly"
          rows="3"
          class="sm:col-span-2 md:col-span-6"
        />

        <div
          v-if="props.modalState.mode !== 'add'"
          class="flex items-center gap-2 sm:col-span-2 md:col-span-6"
        >
          <AppCheckBox
            v-model="active"
            v-bind="activeAttrs"
            binary
            label="Categoría activa"
            :disabled="props.modalState.isReadonly"
          />
        </div>
      </form>
    </div>
  </AppModal>
</template>

<script setup lang="ts">
import { computed, inject } from 'vue';

import type { UseTemplateCategoriesReturn } from '../../composables/useTemplateCategories';

const props = defineProps<{
  modalState: {
    show: boolean;
    mode: 'closed' | 'add' | 'view' | 'edit';
    title: string;
    description: string;
    isReadonly: boolean;
    selectedItem: null | string;
  };
}>();

const emit = defineEmits<{
  'close-modal': [];
}>();

const composable = inject<UseTemplateCategoriesReturn>('useTemplateCategories');
if (!composable) {
  throw new Error('useTemplateCategories no fue provisto');
}

const {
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
  addMutation,
  updateMutation,
} = composable;

const editorTypeOptions = [
  { label: 'Editor Visual Correo (GrapesJS)', value: 'VISUAL_EMAIL' },
  { label: 'Editor de Código HTML (CodeMirror)', value: 'HTML_CODE' },
];

const modalButtons = computed(() => {
  switch (props.modalState.mode) {
    case 'edit':
      return { confirmText: 'Actualizar', cancelText: 'Cancelar' };
    case 'view':
      return { confirmText: '', cancelText: 'Cerrar' };
    default:
      return { confirmText: 'Agregar', cancelText: 'Cancelar' };
  }
});

const onSubmit = handleSubmit(async values => {
  if (props.modalState.mode === 'add') {
    await addMutation.mutateAsync({
      code: values.code.trim().toUpperCase(),
      name: values.name.trim(),
      description: values.description?.trim() || undefined,
      editor_type: values.editor_type,
    });
  } else if (
    props.modalState.mode === 'edit' &&
    props.modalState.selectedItem
  ) {
    await updateMutation.mutateAsync({
      id: props.modalState.selectedItem,
      payload: {
        name: values.name.trim(),
        description: values.description?.trim() || null,
        active: values.active,
      },
    });
  }
  handleClose();
});

const handleClose = () => {
  resetForm();
  emit('close-modal');
};
</script>

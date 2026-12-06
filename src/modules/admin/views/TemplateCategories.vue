<template>
  <div class="py-5 px-5 h-full max-h-full flex items-start justify-center">
    <section
      id="template_categories_content"
      class="w-full xl:w-[85%] flex flex-col gap-5"
    >
      <div
        class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 w-full"
      >
        <AppTitle title="Categorías de Plantillas" class="w-full md:w-auto" />
        <div class="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            outlined
            icon="pi pi-arrow-left"
            label="Volver a plantillas"
            class="w-full sm:w-auto rounded-md"
            @click="router.push({ name: 'templates' })"
          />
          <Button
            type="button"
            icon="pi pi-plus-circle"
            label="Agregar"
            class="w-full sm:w-auto rounded-md"
            @click="openModal('add')"
          />
        </div>
      </div>

      <div
        class="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 w-full"
      >
        <AppSelect
          v-model="filter.status"
          label="Estado"
          :options="statusOptions"
          option-label="name"
          option-value="value"
          class="w-full sm:w-48"
        />
        <Button
          type="button"
          class="w-full sm:w-auto rounded-md"
          icon="pi pi-search"
          label="Buscar"
          @click="debouncedFind"
        />
        <Button
          type="button"
          class="w-full sm:w-auto rounded-md"
          outlined
          :icon="iconFilter"
          label="Limpiar"
          @click="debouncedClean"
        />
      </div>

      <AppSkeleton
        :loading="isFetching"
        variant="table"
        :rows="5"
        :headers="headers"
      >
        <AppDataTable class="w-full" :headers="headers" :items="categories">
          <template #body-code="{ data }">
            <span class="font-mono text-xs sm:text-sm font-semibold">
              {{ data.code }}
            </span>
          </template>

          <template #body-editor_type="{ data }">
            <AppChip
              :label="
                data.editor_type === 'VISUAL_EMAIL'
                  ? 'Visual Correo'
                  : 'Código HTML'
              "
              :severity="
                data.editor_type === 'VISUAL_EMAIL' ? 'info' : 'secondary'
              "
              size="small"
            />
          </template>

          <template #body-active="{ data }">
            <AppChipStatus
              :active="data.active"
              :label="data.active ? 'Activo' : 'Inactivo'"
            />
          </template>

          <template #body-acciones="{ data }">
            <div class="flex items-center justify-center gap-1">
              <Button
                type="button"
                class="rounded-full"
                variant="text"
                icon="pi pi-eye"
                v-tooltip.bottom="'Ver detalle'"
                @click="openModal('view', data)"
              />
              <Button
                type="button"
                class="rounded-full"
                variant="text"
                icon="pi pi-pencil"
                v-tooltip.bottom="'Editar'"
                @click="openModal('edit', data)"
              />
            </div>
          </template>
        </AppDataTable>
      </AppSkeleton>
    </section>

    <TemplateCategoryFormModal
      :modal-state="modalState"
      @close-modal="closeModal"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, provide, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Button } from 'primevue';

import TemplateCategoryFormModal from '../components/templates/TemplateCategoryFormModal.vue';
import { useTemplateCategories } from '../composables/useTemplateCategories';
import type { TemplateCategoryItem } from '../interfaces/templates/template.interface';

const router = useRouter();

const categoryInstance = useTemplateCategories();
provide('useTemplateCategories', categoryInstance);

const {
  headers,
  filter,
  categories,
  isFetching,
  resetForm,
  setCategoryItem,
  debouncedFind,
  debouncedClean,
} = categoryInstance;

const statusOptions = ref<{ name: string; value: boolean | 'Todos' }[]>([
  { name: 'Todos', value: 'Todos' },
  { name: 'Activo', value: true },
  { name: 'Inactivo', value: false },
]);

const modalState = reactive<{
  show: boolean;
  mode: 'closed' | 'add' | 'view' | 'edit';
  title: string;
  description: string;
  isReadonly: boolean;
  selectedItem: null | string;
}>({
  show: false,
  mode: 'closed',
  title: '',
  description: '',
  isReadonly: false,
  selectedItem: null,
});

const openModal = (
  action: 'add' | 'view' | 'edit',
  item?: TemplateCategoryItem,
) => {
  modalState.mode = action;
  modalState.isReadonly = action === 'view';

  if (action === 'add') {
    resetForm();
    modalState.title = 'Nueva Categoría de Plantilla';
    modalState.selectedItem = null;
  } else if (item) {
    setCategoryItem(item);
    modalState.selectedItem = item.id;
    modalState.title =
      action === 'view' ? 'Detalle de Categoría' : 'Editar Categoría';
  }

  modalState.show = true;
};

const closeModal = () => {
  modalState.show = false;
  modalState.mode = 'closed';
  modalState.title = '';
  modalState.description = '';
  modalState.isReadonly = false;
  modalState.selectedItem = null;
  resetForm();
};

const iconFilter = computed(() =>
  filter.status !== undefined && filter.status !== 'Todos'
    ? 'pi pi-filter-slash'
    : 'pi pi-filter',
);
</script>

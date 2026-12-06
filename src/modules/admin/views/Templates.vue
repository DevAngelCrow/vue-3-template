<template>
  <div class="py-5 px-5 h-full max-h-full flex items-start justify-center">
    <section
      id="templates_content"
      class="w-full xl:w-[90%] flex flex-col gap-5"
    >
      <div
        class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 w-full"
      >
        <AppTitle title="Gestión de Plantillas" class="w-full md:w-auto" />
        <div class="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            outlined
            icon="pi pi-tags"
            label="Categorías"
            class="w-full sm:w-auto rounded-md"
            @click="goToCategories"
          />
          <Button
            type="button"
            icon="pi pi-plus-circle"
            label="Nueva plantilla"
            class="w-full sm:w-auto rounded-md"
            @click="goToCreate"
          />
        </div>
      </div>

      <!-- Barra de filtros -->
      <div
        class="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 w-full"
      >
        <AppInputText
          v-model="filter.filter_name"
          label="Buscar por nombre o código..."
          class="w-full sm:w-64"
          append-icon="pi pi-search"
          @keydown.enter="() => debouncedFindTemplates()"
        />

        <AppSelect
          v-model="filter.category_code"
          label="Categoría"
          :options="categoryOptions"
          option-label="name"
          option-value="code"
          show-clear
          class="w-full sm:w-48"
        />

        <AppSelect
          v-model="filter.is_customized"
          label="Origen"
          :options="originOptions"
          option-label="name"
          option-value="value"
          class="w-full sm:w-48"
        />

        <AppSelect
          v-model="filter.status"
          label="Estado"
          :options="statusOptions"
          option-label="name"
          option-value="value"
          class="w-full sm:w-40"
        />

        <Button
          type="button"
          class="w-full sm:w-auto rounded-md"
          icon="pi pi-search"
          label="Buscar"
          @click="() => debouncedFindTemplates()"
        />

        <Button
          type="button"
          class="w-full sm:w-auto rounded-md"
          outlined
          :icon="iconFilter"
          label="Limpiar"
          @click="debouncedCleanSearch"
        />
      </div>

      <!-- Tabla paginada con AppSkeleton -->
      <AppSkeleton
        :loading="isFetching"
        variant="table"
        :rows="pagination.per_page"
        :headers="headers"
        show-paginator
      >
        <AppDataTable
          class="w-full"
          :headers="headers"
          :items="templates"
          :paginator="true"
          :per_page="pagination.per_page"
          :total_items="pagination.total_items"
          :page="pagination.page"
          :show-per-page-options="true"
          :per-page-options="[10, 20, 50, 100]"
          @page-update="handlePagination"
          @per-page-update="handlePerPagePagination"
        >
          <template #body-code="{ data }">
            <div class="flex flex-col gap-1">
              <span class="font-mono text-xs sm:text-sm font-semibold">
                {{ data.code }}
              </span>
              <AppChip
                v-if="data.is_system"
                label="Sistema"
                severity="contrast"
                size="small"
                class="w-fit"
              />
            </div>
          </template>

          <template #body-name="{ data }">
            <div class="flex flex-col">
              <span class="font-medium text-sm text-surface-900">
                {{ data.name }}
              </span>
              <span
                v-if="data.description"
                class="text-xs text-surface-500 line-clamp-1"
              >
                {{ data.description }}
              </span>
            </div>
          </template>

          <template #body-category_name="{ data }">
            <div class="flex flex-col gap-1">
              <span class="text-sm">{{ data.category_name }}</span>
              <span class="text-xs text-surface-500">{{
                data.editor_type === 'VISUAL_EMAIL'
                  ? 'Editor visual'
                  : 'Código HTML'
              }}</span>
            </div>
          </template>

          <template #body-is_customized="{ data }">
            <AppChip
              :label="data.is_customized ? 'Personalizada' : 'Default sistema'"
              :severity="data.is_customized ? 'info' : 'secondary'"
              size="small"
            />
          </template>

          <template #body-current_version="{ data }">
            <span class="font-mono text-xs font-semibold">
              v{{ data.current_version }}
            </span>
          </template>

          <template #body-active="{ data }">
            <AppChipStatus
              :active="data.active"
              :label="data.active ? 'Activo' : 'Inactivo'"
            />
          </template>

          <template #body-updated_at="{ data }">
            <span class="whitespace-nowrap text-xs">
              {{ formatDate(data.updated_at || data.created_at) }}
            </span>
          </template>

          <template #body-acciones="{ data }">
            <div class="flex items-center justify-center gap-0.5">
              <Button
                type="button"
                class="rounded-full"
                variant="text"
                icon="pi pi-pencil"
                v-tooltip.bottom="'Editar'"
                @click="goToEdit(data.id)"
              />
              <Button
                type="button"
                class="rounded-full"
                variant="text"
                icon="pi pi-history"
                v-tooltip.bottom="'Historial de versiones'"
                @click="openVersionsModal(data)"
              />
              <Button
                type="button"
                class="rounded-full"
                variant="text"
                severity="warn"
                icon="pi pi-refresh"
                :disabled="!data.is_system || !data.is_customized"
                v-tooltip.bottom="
                  data.is_system && data.is_customized
                    ? 'Restaurar default del sistema'
                    : 'Solo disponible para plantillas de sistema personalizadas'
                "
                @click="confirmRestoreDefault(data)"
              />
              <Button
                type="button"
                class="rounded-full"
                variant="text"
                :severity="data.active ? 'danger' : 'success'"
                :icon="data.active ? 'pi pi-trash' : 'pi pi-check-circle'"
                :disabled="data.is_system"
                v-tooltip.bottom="
                  data.is_system
                    ? 'Las plantillas de sistema no se pueden desactivar'
                    : data.active
                      ? 'Desactivar'
                      : 'Activar'
                "
                @click="confirmToggleStatus(data)"
              />
            </div>
          </template>
        </AppDataTable>
      </AppSkeleton>
    </section>

    <TemplateVersionsModal
      :show="versionsModal.show"
      :template-id="versionsModal.templateId"
      :template-name="versionsModal.templateName"
      :template-code="versionsModal.templateCode"
      @close="versionsModal.show = false"
    />

    <ConfirmDialog />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Button, ConfirmDialog } from 'primevue';
import { useConfirm } from 'primevue/useconfirm';

import TemplateVersionsModal from '../components/templates/TemplateVersionsModal.vue';
import { useTemplates } from '../composables/useTemplates';
import type { TemplateItem } from '../interfaces/templates/template.interface';

const router = useRouter();
const confirm = useConfirm();

const {
  headers,
  pagination,
  filter,
  templates,
  categoryOptions,
  isFetching,
  restoreDefaultMutation,
  toggleStatusMutation,
  debouncedFindTemplates,
  debouncedCleanSearch,
  formatDate,
} = useTemplates();

const originOptions = ref<{ name: string; value: boolean | 'Todos' }[]>([
  { name: 'Todos', value: 'Todos' },
  { name: 'Personalizada', value: true },
  { name: 'Default sistema', value: false },
]);

const statusOptions = ref<{ name: string; value: boolean | 'Todos' }[]>([
  { name: 'Todos', value: 'Todos' },
  { name: 'Activo', value: true },
  { name: 'Inactivo', value: false },
]);

const versionsModal = reactive<{
  show: boolean;
  templateId: string | null;
  templateName: string;
  templateCode: string;
}>({
  show: false,
  templateId: null,
  templateName: '',
  templateCode: '',
});

const goToCreate = () => {
  router.push({ name: 'template-maintenance' });
};

const goToEdit = (id: string) => {
  router.push({ name: 'template-maintenance', params: { id } });
};

const goToCategories = () => {
  router.push({ name: 'template-categories' });
};

const openVersionsModal = (item: TemplateItem) => {
  versionsModal.templateId = item.id;
  versionsModal.templateName = item.name;
  versionsModal.templateCode = item.code;
  versionsModal.show = true;
};

const confirmRestoreDefault = (item: TemplateItem) => {
  confirm.require({
    header: 'Restaurar plantilla default',
    message: `¿Deseas restaurar "${item.name}" (${item.code}) a la plantilla original del backend? Se conservará el historial de versiones.`,
    icon: 'pi pi-exclamation-triangle',
    rejectLabel: 'Cancelar',
    acceptLabel: 'Restaurar default',
    accept: async () => {
      await restoreDefaultMutation.mutateAsync(item.id);
    },
  });
};

const confirmToggleStatus = (item: TemplateItem) => {
  const actionLabel = item.active ? 'desactivar' : 'activar';
  confirm.require({
    header: `${item.active ? 'Desactivar' : 'Activar'} plantilla`,
    message: `¿Está seguro de ${actionLabel} la plantilla "${item.name}"?`,
    icon: 'pi pi-info-circle',
    rejectLabel: 'Cancelar',
    acceptLabel: item.active ? 'Desactivar' : 'Activar',
    accept: async () => {
      await toggleStatusMutation.mutateAsync(item.id);
    },
  });
};

const handlePagination = (page: number) => {
  if (page + 1 === pagination.page) return;
  pagination.page = page + 1;
};

const handlePerPagePagination = (perPage: number) => {
  if (perPage === pagination.per_page) return;
  pagination.per_page = perPage;
  pagination.page = 1;
};

const iconFilter = computed(() =>
  Object.values(filter).some(v => v !== undefined && v !== 'Todos' && v !== '')
    ? 'pi pi-filter-slash'
    : 'pi pi-filter',
);
</script>

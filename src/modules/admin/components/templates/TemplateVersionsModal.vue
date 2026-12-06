<template>
  <AppModal
    :show="props.show"
    :title="`Historial de versiones: ${props.templateName || props.templateCode || ''}`"
    width="68rem"
    :footer-buttons="false"
    show-icon-close
    @close-modal="handleClose"
  >
    <div class="w-full space-y-4 py-2">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <!-- Listado paginado de versiones -->
        <div class="lg:col-span-6 space-y-3">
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
              :items="versions"
              :paginator="true"
              :per_page="pagination.per_page"
              :total_items="pagination.total_items"
              :page="pagination.page"
              @page-update="handlePagination"
              @per-page-update="handlePerPagePagination"
            >
              <template #body-version_number="{ data }">
                <AppChip
                  :label="`v${data.version_number}`"
                  severity="primary"
                  size="small"
                />
              </template>

              <template #body-created_by_name="{ data }">
                <span class="text-xs text-surface-700">
                  {{ data.created_by_name || 'Sistema' }}
                </span>
              </template>

              <template #body-created_at="{ data }">
                <span class="text-xs whitespace-nowrap">
                  {{ formatVersionDate(data.created_at) }}
                </span>
              </template>

              <template #body-acciones="{ data }">
                <div class="flex items-center justify-center gap-1">
                  <Button
                    type="button"
                    size="small"
                    variant="text"
                    icon="pi pi-eye"
                    v-tooltip.bottom="'Vista previa'"
                    @click="selectedVersion = data"
                  />
                  <Button
                    type="button"
                    size="small"
                    variant="text"
                    severity="warn"
                    icon="pi pi-history"
                    v-tooltip.bottom="'Restaurar esta versión'"
                    @click="openRollbackConfirm(data)"
                  />
                </div>
              </template>
            </AppDataTable>
          </AppSkeleton>
        </div>

        <!-- Vista previa aislada de la versión seleccionada -->
        <div
          class="lg:col-span-6 rounded-lg border border-surface-200 bg-surface-50 p-3 space-y-3"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-sm font-semibold text-surface-900">
              {{
                selectedVersion
                  ? `Vista previa v${selectedVersion.version_number}`
                  : 'Selecciona una versión para previsualizar'
              }}
            </span>
            <Button
              v-if="selectedVersion"
              type="button"
              size="small"
              severity="warn"
              icon="pi pi-history"
              label="Restaurar esta versión"
              @click="openRollbackConfirm(selectedVersion)"
            />
          </div>

          <div
            v-if="selectedVersion"
            class="text-xs text-surface-700 space-y-1 bg-surface-0 p-2.5 rounded border border-surface-200"
          >
            <p v-if="selectedVersion.subject">
              <strong>Asunto:</strong> {{ selectedVersion.subject }}
            </p>
            <p>
              <strong>Nota:</strong>
              {{ selectedVersion.change_note || 'Sin nota de cambio' }}
            </p>
            <p>
              <strong>Autor:</strong>
              {{ selectedVersion.created_by_name || 'Sistema' }} —
              {{ formatVersionDate(selectedVersion.created_at) }}
            </p>
          </div>

          <div
            class="rounded border border-surface-200 bg-surface-0 overflow-hidden"
          >
            <iframe
              v-if="selectedVersion"
              :srcdoc="selectedVersion.html_content"
              sandbox=""
              title="Vista previa de versión"
              class="w-full h-[380px] bg-surface-0"
            ></iframe>
            <div
              v-else
              class="h-[380px] flex items-center justify-center text-sm text-surface-500 px-4 text-center"
            >
              Haz clic en el icono de ojo de cualquier versión para inspeccionar
              su contenido HTML en un entorno aislado.
            </div>
          </div>
        </div>
      </div>

      <!-- Confirmación de rollback con nota opcional -->
      <AppModal
        :show="rollbackModalVisible"
        title="Confirmar rollback de versión"
        title-btn-cancel="Cancelar"
        title-btn-confirm="Restaurar versión"
        width="32rem"
        show-icon-close
        @close-modal="rollbackModalVisible = false"
        @confirm-modal="confirmRollback"
      >
        <div class="w-full space-y-4 py-2">
          <p class="text-sm text-surface-700">
            ¿Deseas restaurar la plantilla al contenido de la versión
            <strong>v{{ versionToRollback?.version_number }}</strong
            >? Se creará una nueva versión activa manteniendo el historial
            previo.
          </p>
          <AppInputText
            v-model="rollbackNote"
            label="Nota de cambio (opcional)"
            placeholder="Ej. Reversión a versión estable anterior"
            maxlength="255"
          />
        </div>
      </AppModal>
    </div>
  </AppModal>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/vue-query';
import { Button } from 'primevue';

import type { TableHeaders } from '@/core/interfaces';
import { useAlertStore } from '@/core/store';
import { FormatDate } from '@/core/utils/dates';

import {
  templateKeys,
  templateVersionKeys,
} from '../../composables/useTemplates';
import type { TemplateVersionItem } from '../../interfaces/templates/template.interface';
import templateServices from '../../services/template.services';

const props = defineProps<{
  show: boolean;
  templateId: string | null;
  templateName?: string;
  templateCode?: string;
}>();

const emit = defineEmits<{
  close: [];
  'rolled-back': [];
}>();

const alert = useAlertStore();
const queryClient = useQueryClient();

const pagination = reactive({
  page: 1,
  per_page: 5,
  total_items: 0,
});

const selectedVersion = ref<TemplateVersionItem | null>(null);
const rollbackModalVisible = ref(false);
const versionToRollback = ref<TemplateVersionItem | null>(null);
const rollbackNote = ref('');

const headers = ref<TableHeaders[]>([
  {
    field: 'version_number',
    header: 'Versión',
    sortable: false,
    alignHeaders: 'center',
    alignItems: 'center',
  },
  {
    field: 'change_note',
    header: 'Nota de cambio',
    sortable: false,
    alignHeaders: 'start',
    alignItems: 'start',
  },
  {
    field: 'created_by_name',
    header: 'Autor',
    sortable: false,
    alignHeaders: 'start',
    alignItems: 'start',
  },
  {
    field: 'created_at',
    header: 'Fecha',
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

const { data: versionsResult, isFetching } = useQuery({
  queryKey: computed(() =>
    templateVersionKeys.list({
      templateId: props.templateId ?? '',
      page: pagination.page,
      per_page: pagination.per_page,
    }),
  ),
  enabled: computed(() => Boolean(props.show && props.templateId)),
  queryFn: async () => {
    const response = await templateServices.getTemplateVersions(
      props.templateId!,
      {
        page: pagination.page,
        per_page: pagination.per_page,
      },
    );
    return response.data;
  },
  placeholderData: keepPreviousData,
});

watch(
  () => versionsResult.value,
  newData => {
    if (newData) {
      pagination.total_items = newData.total_items ?? 0;
      if (!selectedVersion.value && newData.data.length > 0) {
        selectedVersion.value = newData.data[0] ?? null;
      }
    }
  },
  { immediate: true },
);

watch(
  () => props.show,
  visible => {
    if (visible) {
      pagination.page = 1;
      selectedVersion.value = null;
    }
  },
);

const versions = computed<TemplateVersionItem[]>(
  () => versionsResult.value?.data ?? [],
);

const rollbackMutation = useMutation({
  mutationFn: ({
    id,
    versionId,
    changeNote,
  }: {
    id: string;
    versionId: string;
    changeNote?: string;
  }) =>
    templateServices.rollbackTemplateVersion(id, versionId, {
      change_note: changeNote || undefined,
    }),
  onSuccess: response => {
    queryClient.invalidateQueries({ queryKey: templateKeys.all });
    if (props.templateId) {
      queryClient.invalidateQueries({
        queryKey: templateKeys.detail(props.templateId),
      });
    }
    queryClient.invalidateQueries({ queryKey: templateVersionKeys.all });
    alert.showAlert({
      type: 'success',
      title:
        response.data.message || 'Rollback de plantilla aplicado con éxito',
      show: true,
    });
  },
});

const openRollbackConfirm = (version: TemplateVersionItem) => {
  versionToRollback.value = version;
  rollbackNote.value = `Rollback a versión v${version.version_number}`;
  rollbackModalVisible.value = true;
};

const confirmRollback = async () => {
  if (!props.templateId || !versionToRollback.value) return;
  await rollbackMutation.mutateAsync({
    id: props.templateId,
    versionId: versionToRollback.value.id,
    changeNote: rollbackNote.value.trim() || undefined,
  });
  rollbackModalVisible.value = false;
  versionToRollback.value = null;
  emit('rolled-back');
  emit('close');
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

const formatVersionDate = (value: string | null | undefined): string =>
  FormatDate(value, 'DD/MM/YYYY HH:mm') ?? '—';

const handleClose = () => {
  rollbackModalVisible.value = false;
  selectedVersion.value = null;
  emit('close');
};
</script>

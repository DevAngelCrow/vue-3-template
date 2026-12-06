<template>
  <AppModal
    :show="props.show"
    title="Gestor de imágenes para correo (HTTPS)"
    width="56rem"
    :footer-buttons="false"
    show-icon-close
    @close-modal="handleClose"
  >
    <div class="w-full space-y-4 py-2">
      <Message severity="info" :closable="false">
        Por seguridad y compatibilidad con Gmail, Outlook y otros clientes de
        correo, solo se permiten imágenes con URL pública
        <strong>https://</strong>.
      </Message>

      <!-- Opción 1: Pegar URL HTTPS pública directamente -->
      <div
        class="rounded-lg border border-surface-200 bg-surface-50 p-4 space-y-3"
      >
        <h5 class="text-sm font-semibold text-surface-900">
          1. Insertar URL HTTPS pública
        </h5>
        <div
          class="flex flex-col sm:flex-row items-stretch sm:items-start gap-3"
        >
          <AppInputText
            v-model="manualUrl"
            label="URL pública de la imagen (https://...)"
            placeholder="https://cdn.tudominio.com/assets/logo.png"
            :error-messages="manualUrlError"
            class="flex-1"
          />
          <Button
            type="button"
            icon="pi pi-check"
            label="Insertar URL"
            class="sm:mt-1 shrink-0"
            :disabled="!isPublicHttpsUrl(manualUrl)"
            @click="insertManualUrl"
          />
        </div>
        <div
          v-if="isPublicHttpsUrl(manualUrl)"
          class="flex items-center gap-3 pt-1"
        >
          <img
            :src="manualUrl.trim()"
            alt="Vista previa"
            class="h-14 w-14 rounded border border-surface-200 object-contain bg-surface-0"
          />
          <span class="text-xs text-success-700 font-medium">
            URL HTTPS pública válida lista para insertar.
          </span>
        </div>
      </div>

      <!-- Opción 2: Subir o elegir desde storage-files -->
      <div class="rounded-lg border border-surface-200 p-4 space-y-4">
        <div
          class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
        >
          <div>
            <h5 class="text-sm font-semibold text-surface-900">
              2. Galería de Storage (`storage-files`)
            </h5>
            <p class="text-xs text-surface-600">
              Solo se pueden insertar archivos cuya URL resuelta sea
              <code>https://</code> pública.
            </p>
          </div>
          <Button
            type="button"
            size="small"
            outlined
            icon="pi pi-refresh"
            label="Actualizar"
            @click="() => refetchFiles()"
          />
        </div>

        <Message v-if="hasNonHttpsFiles" severity="warn" :closable="false">
          Algunos archivos almacenados usan almacenamiento local o rutas sin
          HTTPS público (<code>http://</code> o relativas). Esos archivos están
          bloqueados para plantillas de correo; configura un proveedor S3/CDN
          con URL HTTPS o pega una URL pública arriba.
        </Message>

        <!-- Subida rápida a storage-files -->
        <div
          class="rounded-md border border-dashed border-surface-300 bg-surface-50 p-3 space-y-3"
        >
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <AppSelect
              v-model="selectedProviderCode"
              label="Proveedor (opcional)"
              :options="activeProviders"
              option-label="name"
              option-value="code"
              show-clear
            />
            <div class="flex flex-col sm:flex-row gap-2 sm:justify-end">
              <FileUpload
                mode="basic"
                accept="image/png,image/jpeg,image/webp,image/gif"
                :max-file-size="5242880"
                choose-label="Subir imagen a email_assets"
                :auto="false"
                custom-upload
                @select="onSelectUploadFile"
              />
            </div>
          </div>
          <Message v-if="uploadWarning" severity="warn" :closable="false">
            {{ uploadWarning }}
          </Message>
        </div>

        <!-- Lista de imágenes -->
        <AppSkeleton :loading="isFetchingFiles" variant="card">
          <div
            v-if="imageFiles.length === 0"
            class="text-center py-6 text-sm text-surface-500"
          >
            No hay imágenes registradas en el almacenamiento.
          </div>
          <div
            v-else
            class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1"
          >
            <div
              v-for="item in imageFiles"
              :key="item.file.id"
              class="rounded-lg border border-surface-200 p-2.5 flex flex-col gap-2 bg-surface-0"
            >
              <div
                class="h-24 w-full rounded bg-surface-50 border border-surface-100 flex items-center justify-center overflow-hidden"
              >
                <img
                  :src="item.resolvedUrl"
                  :alt="item.file.filename"
                  class="max-h-full max-w-full object-contain"
                />
              </div>
              <p
                class="text-xs font-medium text-surface-900 truncate"
                :title="item.file.filename"
              >
                {{ item.file.filename }}
              </p>
              <div class="flex items-center justify-between gap-2">
                <AppChip
                  :label="item.isHttps ? 'HTTPS público' : 'No HTTPS'"
                  :severity="item.isHttps ? 'success' : 'warn'"
                  size="small"
                />
                <Button
                  type="button"
                  size="small"
                  label="Usar"
                  icon="pi pi-check"
                  :disabled="!item.isHttps"
                  @click="selectHttpsUrl(item.resolvedUrl)"
                />
              </div>
            </div>
          </div>
        </AppSkeleton>
      </div>
    </div>
  </AppModal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { Button, FileUpload, Message } from 'primevue';
import type { FileUploadSelectEvent } from 'primevue/fileupload';

import { API_BASE_URL } from '@/core/config/axios';
import { useAlertStore } from '@/core/store';

import type { ProviderStorageResponse } from '../../interfaces/storage/provider-storage.interface';
import type { StorageFileResponse } from '../../interfaces/storage/storage-file.interface';
import adminServices from '../../services/admin.services';
import { isPublicHttpsUrl } from '../../utils/templateValidation';

const props = defineProps<{
  show: boolean;
}>();

const emit = defineEmits<{
  close: [];
  select: [url: string];
}>();

const alert = useAlertStore();
const queryClient = useQueryClient();

const manualUrl = ref('');
const selectedProviderCode = ref<string | undefined>(undefined);
const uploadWarning = ref('');

const manualUrlError = computed(() => {
  const value = manualUrl.value.trim();
  if (!value) return '';
  return isPublicHttpsUrl(value)
    ? ''
    : 'Debe ser una URL pública válida con protocolo https://';
});

const resolveFileUrl = (path: string): string => {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const apiOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${apiOrigin}${normalizedPath}`;
};

const { data: providersData } = useQuery({
  queryKey: ['template-email-storage-providers'],
  enabled: computed(() => props.show),
  queryFn: async () => {
    const res = await adminServices.getProviderStorages({
      page: 1,
      per_page: 100,
    });
    return res.data.data;
  },
});

const activeProviders = computed<ProviderStorageResponse[]>(() =>
  (providersData.value ?? []).filter(provider => provider.active),
);

const {
  data: storageFilesData,
  isFetching: isFetchingFiles,
  refetch: refetchFiles,
} = useQuery({
  queryKey: ['template-email-storage-files'],
  enabled: computed(() => props.show),
  queryFn: async () => {
    const res = await adminServices.getStorageFiles({
      page: 1,
      per_page: 50,
    });
    return res.data.data;
  },
});

interface ResolvedStorageImage {
  file: StorageFileResponse;
  resolvedUrl: string;
  isHttps: boolean;
}

const imageFiles = computed<ResolvedStorageImage[]>(() => {
  const items = storageFilesData.value ?? [];
  return items
    .filter(file => file.mime_type.startsWith('image/'))
    .map(file => {
      const resolvedUrl = resolveFileUrl(file.path);
      return {
        file,
        resolvedUrl,
        isHttps: isPublicHttpsUrl(resolvedUrl),
      };
    });
});

const hasNonHttpsFiles = computed(() =>
  imageFiles.value.some(item => !item.isHttps),
);

const uploadMutation = useMutation({
  mutationFn: async (file: File) =>
    adminServices.uploadStorageFile(file, {
      provider_code: selectedProviderCode.value || undefined,
      folder: 'email_assets',
    }),
  onSuccess: response => {
    uploadWarning.value = '';
    queryClient.invalidateQueries({
      queryKey: ['template-email-storage-files'],
    });
    const uploaded = response.data.data;
    const resolved = uploaded?.path ? resolveFileUrl(uploaded.path) : '';
    if (resolved && isPublicHttpsUrl(resolved)) {
      alert.showAlert({
        type: 'success',
        title: 'Imagen subida e insertada con URL HTTPS',
        show: true,
      });
      selectHttpsUrl(resolved);
    } else {
      uploadWarning.value =
        'El archivo se subió al almacenamiento, pero su URL resultante no es un enlace HTTPS público (' +
        (resolved || 'ruta local') +
        '). No se insertó en el correo; usa un proveedor S3/CDN HTTPS o pega una URL https:// pública.';
    }
  },
});

const onSelectUploadFile = async (event: FileUploadSelectEvent) => {
  const selected = Array.isArray(event.files) ? event.files[0] : event.files;
  if (!(selected instanceof File)) return;
  await uploadMutation.mutateAsync(selected);
};

const selectHttpsUrl = (url: string) => {
  if (!isPublicHttpsUrl(url)) return;
  emit('select', url.trim());
  manualUrl.value = '';
  uploadWarning.value = '';
  emit('close');
};

const insertManualUrl = () => {
  selectHttpsUrl(manualUrl.value);
};

const handleClose = () => {
  uploadWarning.value = '';
  emit('close');
};
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <!-- Barra de variables e integridad -->
    <div
      class="flex flex-col gap-3 rounded-lg border border-surface-200 bg-surface-50 p-4"
    >
      <div
        class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
      >
        <div class="flex flex-col gap-1">
          <span class="text-sm font-semibold text-surface-900">
            Variables disponibles y validaciones de correo
          </span>
          <span class="text-xs text-surface-600">
            Selecciona un bloque de texto en el lienzo y haz clic en una
            variable para insertarla, o cópiala para pegarla en cualquier lugar.
          </span>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button
            v-if="props.defaultHtml && !props.readonly"
            type="button"
            size="small"
            outlined
            icon="pi pi-history"
            label="Cargar base default"
            @click="emit('load-default')"
          />
          <Button
            v-if="!props.readonly"
            type="button"
            size="small"
            outlined
            icon="pi pi-image"
            label="Insertar imagen HTTPS"
            @click="openStandaloneAssetModal"
          />
        </div>
      </div>

      <div
        v-if="props.requiredVariables.length > 0"
        class="flex flex-wrap items-center gap-2"
      >
        <span class="text-xs font-medium text-surface-700">Obligatorias:</span>
        <Button
          v-for="variable in props.requiredVariables"
          :key="`req-${variable}`"
          type="button"
          size="small"
          :severity="isVarPresent(variable) ? 'success' : 'danger'"
          :outlined="!isVarPresent(variable)"
          :icon="
            isVarPresent(variable) ? 'pi pi-check-circle' : 'pi pi-times-circle'
          "
          :label="`{{${variable}}}`"
          :disabled="props.readonly"
          @click="insertVariable(variable)"
        />
      </div>

      <div
        v-if="props.optionalVariables.length > 0"
        class="flex flex-wrap items-center gap-2"
      >
        <span class="text-xs font-medium text-surface-700">Opcionales:</span>
        <Button
          v-for="variable in props.optionalVariables"
          :key="`opt-${variable}`"
          type="button"
          size="small"
          severity="secondary"
          outlined
          icon="pi pi-plus"
          :label="`{{${variable}}}`"
          :disabled="props.readonly"
          @click="insertVariable(variable)"
        />
      </div>

      <Message
        v-if="missingRequired.length > 0"
        severity="error"
        :closable="false"
      >
        Faltan variables obligatorias en el contenido del correo:
        {{ missingRequiredLabel }}
      </Message>

      <Message
        v-if="invalidImageSources.length > 0"
        severity="error"
        :closable="false"
      >
        Se detectaron imágenes sin protocolo HTTPS público (bloqueado para
        guardar): {{ invalidImageSources.join(', ') }}. Usa únicamente URLs
        <code>https://</code> públicas o variables <code v-pre>{{...}}</code
        >.
      </Message>

      <Message v-if="containsScriptTag" severity="error" :closable="false">
        Las plantillas de correo no pueden contener etiquetas
        <code>&lt;script&gt;</code>.
      </Message>
    </div>

    <!-- Contenedor GrapesJS -->
    <div
      class="w-full rounded-lg border border-surface-200 overflow-hidden bg-surface-0 relative"
    >
      <div
        v-if="props.readonly"
        class="px-3 py-2 bg-surface-100 border-b border-surface-200 text-xs text-surface-700"
      >
        Modo solo lectura: visualizando contenido actual.
      </div>
      <div ref="grapesContainerRef" class="w-full min-h-[640px]"></div>
    </div>

    <EmailAssetPickerModal
      :show="assetModalOpen"
      @close="handleCloseAssetModal"
      @select="handleSelectAssetUrl"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Editor, ProjectData } from 'grapesjs';
import grapesjs from 'grapesjs';
import 'grapesjs/dist/css/grapes.min.css';
import grapesjsPresetNewsletter from 'grapesjs-preset-newsletter';
import { Button, Message } from 'primevue';

import { useAlertStore } from '@/core/store';

import EmailAssetPickerModal from './EmailAssetPickerModal.vue';
import {
  findInvalidEmailImageSources,
  getMissingRequiredVariables,
  hasScriptTag,
  hasTemplateVariable,
  isAllowedEmailImageSrc,
} from '../../utils/templateValidation';

interface GrapesCustomAssetProps {
  select?: (asset: string, complete?: boolean) => void;
  close?: () => void;
}

const props = withDefaults(
  defineProps<{
    htmlContent: string;
    designJson?: Record<string, unknown> | null;
    requiredVariables?: string[];
    optionalVariables?: string[];
    defaultHtml?: string | null;
    readonly?: boolean;
  }>(),
  {
    designJson: null,
    requiredVariables: () => [],
    optionalVariables: () => [],
    defaultHtml: null,
    readonly: false,
  },
);

const emit = defineEmits<{
  'update:htmlContent': [value: string];
  'update:designJson': [value: Record<string, unknown> | null];
  'load-default': [];
}>();

const alert = useAlertStore();
const grapesContainerRef = ref<HTMLDivElement | null>(null);
const assetModalOpen = ref(false);

let editorInstance: Editor | null = null;
let pendingAssetProps: GrapesCustomAssetProps | null = null;
let isSyncingFromParent = false;
let syncTimer: ReturnType<typeof setTimeout> | null = null;

const isVarPresent = (variable: string): boolean =>
  hasTemplateVariable(props.htmlContent, variable);

const missingRequired = computed(() =>
  getMissingRequiredVariables(props.htmlContent, props.requiredVariables),
);

const missingRequiredLabel = computed(() =>
  missingRequired.value.map(v => `{{${v}}}`).join(', '),
);

const invalidImageSources = computed(() =>
  findInvalidEmailImageSources(props.htmlContent),
);

const containsScriptTag = computed(() => hasScriptTag(props.htmlContent));

const extractCompiledHtml = (editor: Editor): string => {
  try {
    const inlined = editor.runCommand('gjs-get-inlined-html');
    if (typeof inlined === 'string' && inlined.trim().length > 0) {
      return inlined;
    }
  } catch {
    // Fallback al HTML + CSS directo si juice no pudo procesar algún fragmento
  }
  const bodyHtml = editor.getHtml();
  const css = editor.getCss();
  return css ? `<style>${css}</style>${bodyHtml}` : bodyHtml;
};

const emitEditorState = () => {
  if (!editorInstance || isSyncingFromParent) return;
  const compiledHtml = extractCompiledHtml(editorInstance);
  const projectData = editorInstance.getProjectData() as Record<
    string,
    unknown
  >;
  emit('update:htmlContent', compiledHtml);
  emit('update:designJson', projectData);
};

const scheduleEmitState = () => {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    emitEditorState();
  }, 180);
};

const loadIntoEditor = (
  html: string,
  design: Record<string, unknown> | null | undefined,
) => {
  if (!editorInstance) return;
  isSyncingFromParent = true;
  try {
    if (
      design &&
      typeof design === 'object' &&
      Object.keys(design).length > 0
    ) {
      editorInstance.loadProjectData(design as ProjectData);
    } else if (html && html.trim().length > 0) {
      editorInstance.setComponents(html);
    } else {
      editorInstance.setComponents(
        '<table width="100%" cellpadding="20"><tr><td align="center"><p>Comienza a diseñar tu plantilla aquí.</p></td></tr></table>',
      );
    }
  } finally {
    setTimeout(() => {
      isSyncingFromParent = false;
    }, 50);
  }
};

const openStandaloneAssetModal = () => {
  pendingAssetProps = null;
  assetModalOpen.value = true;
};

const handleSelectAssetUrl = (url: string) => {
  if (pendingAssetProps?.select) {
    pendingAssetProps.select(url, true);
    pendingAssetProps = null;
  } else if (editorInstance) {
    const selected = editorInstance.getSelected();
    if (selected && selected.is('image')) {
      selected.addAttributes({ src: url });
    } else {
      editorInstance.addComponents(
        `<img src="${url}" alt="Imagen" style="max-width:100%;height:auto;" />`,
      );
    }
  }
  emitEditorState();
};

const handleCloseAssetModal = () => {
  assetModalOpen.value = false;
  if (pendingAssetProps?.close) {
    pendingAssetProps.close();
  }
  pendingAssetProps = null;
};

const insertVariable = async (variable: string) => {
  if (props.readonly) return;
  const token = `{{${variable}}}`;

  if (editorInstance) {
    const selected = editorInstance.getSelected();
    if (selected) {
      const currentContent = selected.get('content');
      if (typeof currentContent === 'string') {
        selected.set('content', `${currentContent} ${token}`.trim());
        emitEditorState();
        return;
      }
      const viewEl = selected.getEl();
      if (viewEl && selected.is('text')) {
        viewEl.innerHTML = `${viewEl.innerHTML} ${token}`;
        selected.set('content', viewEl.innerHTML);
        emitEditorState();
        return;
      }
    }
    editorInstance.addComponents(`<p>${token}</p>`);
    emitEditorState();
    return;
  }

  try {
    await navigator.clipboard.writeText(token);
    alert.showAlert({
      type: 'success',
      title: `Variable ${token} copiada al portapapeles`,
      show: true,
    });
  } catch {
    // Ignorar error de portapapeles
  }
};

const forceSync = () => {
  emitEditorState();
};

defineExpose({
  forceSync,
  loadIntoEditor,
});

onMounted(() => {
  if (!grapesContainerRef.value) return;

  editorInstance = grapesjs.init({
    container: grapesContainerRef.value,
    height: '640px',
    width: 'auto',
    storageManager: false,
    plugins: [grapesjsPresetNewsletter],
    pluginsOpts: {
      'grapesjs-preset-newsletter': {
        modalTitleImport: 'Importar HTML de correo',
        modalBtnImport: 'Importar',
        modalTitleExport: 'Exportar HTML',
        textCleanCanvas: '¿Limpiar todo el lienzo?',
      },
    },
    assetManager: {
      upload: false,
      embedAsBase64: false,
      custom: {
        open(amProps: GrapesCustomAssetProps) {
          pendingAssetProps = amProps;
          assetModalOpen.value = true;
        },
        close() {
          assetModalOpen.value = false;
        },
      },
    },
  });

  loadIntoEditor(props.htmlContent, props.designJson);

  editorInstance.on('update', () => {
    scheduleEmitState();
  });

  editorInstance.on('component:update:attributes', component => {
    if (component && component.is('image')) {
      const attrs = component.getAttributes();
      const src = typeof attrs.src === 'string' ? attrs.src : '';
      if (src && !isAllowedEmailImageSrc(src)) {
        alert.showAlert({
          type: 'error',
          title: 'URL de imagen no permitida',
          content:
            'Solo se permiten imágenes con URL pública https:// o variables {{...}} en correos.',
          show: true,
        });
      }
    }
    scheduleEmitState();
  });
});

watch(
  () => props.designJson,
  (newDesign, oldDesign) => {
    if (!editorInstance || isSyncingFromParent) return;
    if (newDesign !== oldDesign && newDesign === null && props.htmlContent) {
      loadIntoEditor(props.htmlContent, null);
    }
  },
);

onBeforeUnmount(() => {
  if (syncTimer) clearTimeout(syncTimer);
  editorInstance?.destroy();
  editorInstance = null;
});
</script>

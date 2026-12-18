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
            Variables de plantilla
          </span>
          <span class="text-xs text-surface-600">
            Haz clic en una variable para insertarla en la posición del cursor.
          </span>
        </div>
        <Button
          v-if="props.defaultHtml && !props.readonly"
          type="button"
          size="small"
          outlined
          icon="pi pi-history"
          label="Cargar base default"
          @click="emit('load-default')"
        />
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
        Faltan variables obligatorias en el HTML:
        {{ missingRequiredLabel }}
      </Message>

      <div
        v-if="isDocsLoginTemplate"
        class="flex flex-wrap items-center gap-2 pt-1 border-t border-surface-200"
      >
        <span class="text-xs font-medium text-surface-700">
          Integridad DOCS_LOGIN:
        </span>
        <AppChip
          v-for="item in docsIntegrity.checks"
          :key="item.key"
          :label="item.label"
          :icon="item.ok ? 'pi pi-check' : 'pi pi-exclamation-triangle'"
          :severity="item.ok ? 'success' : 'danger'"
          size="small"
        />
      </div>
    </div>

    <!-- Split view: CodeMirror + Preview iframe -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
      <div
        class="flex flex-col rounded-lg border border-surface-200 overflow-hidden bg-surface-900"
      >
        <div
          class="flex items-center justify-between px-3 py-2 bg-surface-800 text-surface-0 border-b border-surface-700"
        >
          <span class="text-xs font-semibold flex items-center gap-2">
            <i class="pi pi-code"></i>
            Código HTML (CodeMirror 6)
          </span>
          <span class="text-xs text-surface-300">
            {{ props.modelValue.length }} caracteres
          </span>
        </div>
        <div
          ref="editorContainerRef"
          class="w-full h-[540px] overflow-auto text-sm"
        ></div>
      </div>

      <div
        class="flex flex-col rounded-lg border border-surface-200 overflow-hidden bg-surface-0"
      >
        <div
          class="flex items-center justify-between px-3 py-2 bg-surface-100 border-b border-surface-200"
        >
          <span
            class="text-xs font-semibold text-surface-800 flex items-center gap-2"
          >
            <i class="pi pi-eye"></i>
            Vista previa aislada
          </span>
          <div class="flex items-center gap-1">
            <Button
              type="button"
              size="small"
              :variant="previewMode === 'desktop' ? undefined : 'text'"
              icon="pi pi-desktop"
              v-tooltip.bottom="'Escritorio'"
              @click="previewMode = 'desktop'"
            />
            <Button
              type="button"
              size="small"
              :variant="previewMode === 'mobile' ? undefined : 'text'"
              icon="pi pi-mobile"
              v-tooltip.bottom="'Móvil'"
              @click="previewMode = 'mobile'"
            />
          </div>
        </div>
        <div
          class="flex-1 bg-surface-100 p-3 flex justify-center overflow-auto"
        >
          <iframe
            :srcdoc="props.modelValue"
            sandbox=""
            title="Vista previa HTML aislada"
            :class="[
              'h-[516px] rounded border border-surface-200 bg-surface-0 transition-all',
              previewMode === 'mobile' ? 'w-[375px] max-w-full' : 'w-full',
            ]"
          ></iframe>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { html } from '@codemirror/lang-html';
import { Compartment, EditorState } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import type { ViewUpdate } from '@codemirror/view';
import { basicSetup, EditorView } from 'codemirror';
import { Button, Message } from 'primevue';

import {
  checkDocsLoginIntegrity,
  getMissingRequiredVariables,
  hasTemplateVariable,
} from '../../utils/templateValidation';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    requiredVariables?: string[];
    optionalVariables?: string[];
    defaultHtml?: string | null;
    templateCode?: string;
    readonly?: boolean;
  }>(),
  {
    requiredVariables: () => [],
    optionalVariables: () => [],
    defaultHtml: null,
    templateCode: '',
    readonly: false,
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'load-default': [];
}>();

const editorContainerRef = ref<HTMLDivElement | null>(null);
const previewMode = ref<'desktop' | 'mobile'>('desktop');

let editorView: EditorView | null = null;
const readOnlyCompartment = new Compartment();
let isSyncingFromProp = false;

const isVarPresent = (variable: string): boolean =>
  hasTemplateVariable(props.modelValue, variable);

const missingRequired = computed(() =>
  getMissingRequiredVariables(props.modelValue, props.requiredVariables),
);

const missingRequiredLabel = computed(() =>
  missingRequired.value.map(v => `{{${v}}}`).join(', '),
);

const isDocsLoginTemplate = computed(
  () => props.templateCode?.toUpperCase() === 'DOCS_LOGIN',
);

const docsIntegrity = computed(() => checkDocsLoginIntegrity(props.modelValue));

const insertVariable = (variable: string) => {
  if (props.readonly || !editorView) return;
  const token = `{{${variable}}}`;
  const selection = editorView.state.selection.main;
  editorView.dispatch({
    changes: { from: selection.from, to: selection.to, insert: token },
    selection: { anchor: selection.from + token.length },
  });
  editorView.focus();
};

onMounted(() => {
  if (!editorContainerRef.value) return;

  const state = EditorState.create({
    doc: props.modelValue,
    extensions: [
      basicSetup,
      html(),
      oneDark,
      EditorView.lineWrapping,
      readOnlyCompartment.of([
        EditorState.readOnly.of(props.readonly),
        EditorView.editable.of(!props.readonly),
      ]),
      EditorView.updateListener.of((update: ViewUpdate) => {
        if (update.docChanged && !isSyncingFromProp) {
          emit('update:modelValue', update.state.doc.toString());
        }
      }),
    ],
  });

  editorView = new EditorView({
    state,
    parent: editorContainerRef.value,
  });
});

watch(
  () => props.modelValue,
  newValue => {
    if (!editorView) return;
    const currentValue = editorView.state.doc.toString();
    if (newValue === currentValue) return;
    isSyncingFromProp = true;
    editorView.dispatch({
      changes: { from: 0, to: currentValue.length, insert: newValue },
    });
    isSyncingFromProp = false;
  },
);

watch(
  () => props.readonly,
  newReadonly => {
    if (!editorView) return;
    editorView.dispatch({
      effects: readOnlyCompartment.reconfigure([
        EditorState.readOnly.of(newReadonly),
        EditorView.editable.of(!newReadonly),
      ]),
    });
  },
);

onBeforeUnmount(() => {
  editorView?.destroy();
  editorView = null;
});
</script>

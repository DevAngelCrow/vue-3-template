<template>
  <AppModal
    :show="props.show"
    title="Enviar correo de prueba"
    title-btn-cancel="Cancelar"
    title-btn-confirm="Enviar prueba"
    width="34rem"
    show-icon-close
    @close-modal="handleClose"
    @confirm-modal="onSubmit"
  >
    <div class="w-full space-y-4 py-2">
      <p class="text-sm text-surface-700">
        Se enviará un correo de prueba con el asunto y HTML actuales del editor
        usando valores de ejemplo para las variables <code v-pre>{{...}}</code
        >.
      </p>

      <Message
        v-if="invalidImages.length > 0"
        severity="error"
        :closable="false"
      >
        El borrador contiene imágenes sin URL HTTPS pública:
        {{ invalidImages.join(', ') }}. Corrígelas antes de enviar la prueba.
      </Message>

      <form class="w-full space-y-4" @submit.prevent="onSubmit">
        <AppInputText
          v-model="toEmail"
          v-bind="toEmailAttrs"
          label="Correo destinatario*"
          placeholder="qa@ejemplo.com"
          :error-messages="errors.to_email"
        />
      </form>
    </div>
  </AppModal>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useMutation } from '@tanstack/vue-query';
import { Message } from 'primevue';
import { useForm } from 'vee-validate';
import * as yup from 'yup';

import { useAlertStore } from '@/core/store';
import { emailFormat } from '@/core/utils/validationRules';

import templateServices from '../../services/template.services';
import { findInvalidEmailImageSources } from '../../utils/templateValidation';

const props = defineProps<{
  show: boolean;
  templateId: string | null;
  subject?: string | null;
  htmlContent?: string | null;
}>();

const emit = defineEmits<{
  close: [];
}>();

const alert = useAlertStore();

const { errors, defineField, handleSubmit, resetForm } = useForm<{
  to_email: string;
}>({
  initialValues: {
    to_email: '',
  },
  validationSchema: yup.object({
    to_email: emailFormat(
      'Formato de correo electrónico inválido',
      true,
      'El correo destinatario es obligatorio',
    ),
  }),
});

const [toEmail, toEmailAttrs] = defineField('to_email');

const invalidImages = computed(() =>
  findInvalidEmailImageSources(props.htmlContent ?? ''),
);

const sendTestMutation = useMutation({
  mutationFn: async (email: string) => {
    if (!props.templateId) {
      throw new Error('Template ID requerido');
    }
    return templateServices.sendTestTemplateEmail(props.templateId, {
      to_email: email,
      subject: props.subject || undefined,
      html_content: props.htmlContent || undefined,
    });
  },
  onSuccess: response => {
    alert.showAlert({
      type: 'success',
      title: response.data.message || 'Correo de prueba enviado exitosamente',
      show: true,
    });
    handleClose();
  },
});

const onSubmit = handleSubmit(async values => {
  if (invalidImages.value.length > 0) {
    alert.showAlert({
      type: 'error',
      title: 'Imágenes no HTTPS detectadas',
      content:
        'Corrige las URLs de imagen a https:// antes de enviar el correo de prueba.',
      show: true,
    });
    return;
  }
  await sendTestMutation.mutateAsync(values.to_email.trim());
});

const handleClose = () => {
  resetForm();
  emit('close');
};
</script>

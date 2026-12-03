---
name: vue3-vee-validate-forms
description: Use this skill when building or refactoring complex reactive forms with Vee-Validate 4, Yup validation schemas, global AppInput* components, modalState synchronization, and error handling in vue-3-template.
---

# Formularios Reactivos con Vee-Validate 4 y Yup

Esta habilidad es el estándar para implementar formularios tipados y validados en `vue-3-template` mediante `vee-validate`, esquemas de `yup` (incluyendo las reglas centralizadas en `@/core/utils/validationRules`) y componentes globales de interfaz `AppInput*`.

---

## 1. Principios Mandatorios de Formularios

1. **Uso de `defineField`**:
   - Para cada campo reactivo, utilizar la desestructuración `const [field, fieldAttrs] = defineField('fieldName')`.
   - Enlazar al componente con `v-model="field"` y `v-bind="fieldAttrs"`.
2. **Reutilizar Reglas Centralizadas y Catálogos Dinámicos**:
   - Importar utilidades de `@/core/utils/validationRules`: `requiredText`, `noEmojis`, `requiredNumber`, `optionalNumber`, `emailFormat`, `passwordValidation`.
   - Todo selector de catálogo de dominio (`AppSelect`, `AppMultiSelect`, `AppAutocomplete`) debe consumir su endpoint mediante TanStack Query (`useQuery`), nunca arreglos quemados en el componente.
3. **Alineación Estricto con DTOs de `hexagonal_template_nestjs`**:
   - Requeridos, `@MaxLength`/`@MinLength` y tipos del esquema Yup deben reflejar exactamente los validadores de `class-validator` del DTO; con `forbidNonWhitelisted: true`, omitir campos que el `Update*Dto` no admita (ver `fullstack-contract-sync`).
4. **Mapeo de Errores Semánticos**:
   - Pasar `:error-messages="errors.fieldName"` al componente `AppInput*`. Los componentes de la plantilla muestran los mensajes de error automáticamente con el token semántico `text-danger-600`.
5. **Ciclo de Vida con `modalState`**:
   - Al abrir en modo `add`: invocar `resetForm()`.
   - Al abrir en modo `edit` o `view`: invocar `setValues(itemData)`.
   - En modo `view`: pasar `:disabled="true"` o `:isReadonly="true"` a los inputs y ocultar el botón de envío.

---

## 2. Catálogo de Enlace con Componentes Globales `App*`

| Componente         | Tipo de Dato              | Sintaxis de Enlace                         | Props Clave                                                 |
| :----------------- | :------------------------ | :----------------------------------------- | :---------------------------------------------------------- |
| `AppInputText`     | `string`                  | `v-model="name" v-bind="nameAttrs"`        | `label`, `placeholder`, `:error-messages="errors.name"`     |
| `AppSelect`        | `string \| number`        | `v-model="roleId" v-bind="roleAttrs"`      | `:options="roles" optionLabel="name" optionValue="id"`      |
| `AppMultiSelect`   | `Array<string \| number>` | `v-model="permissions" v-bind="permAttrs"` | `:options="permissionsList" optionLabel="label"`            |
| `AppInputNumber`   | `number`                  | `v-model="stock" v-bind="stockAttrs"`      | `label`, `:min="0"`, `:max="9999"`, `:error-messages="..."` |
| `AppInputMoney`    | `number`                  | `v-model="price" v-bind="priceAttrs"`      | `label`, `currency="USD"`, `mode="currency"`                |
| `AppDatePicker`    | `Date \| string`          | `v-model="birthDate" v-bind="birthAttrs"`  | `label`, `dateFormat="yy-mm-dd"`, `showIcon`                |
| `AppCheckBox`      | `boolean`                 | `v-model="active" v-bind="activeAttrs"`    | `binary`, `label="Activo"`                                  |
| `AppInputTextArea` | `string`                  | `v-model="description" v-bind="descAttrs"` | `label`, `rows="4"`, `:autoResize="true"`                   |

---

## 3. Ejemplo Completo: Esquema y Formulario Reactivo

```typescript
// En el Composable (src/modules/<modulo>/composables/useProduct.ts)
import { useForm } from 'vee-validate';
import * as yup from 'yup';
import {
  requiredText,
  noEmojis,
  requiredNumber,
} from '@/core/utils/validationRules';
import type { ProductForm } from '../interfaces/product.form.interface';

export function useProductForm() {
  const {
    errors,
    defineField,
    handleSubmit,
    resetForm,
    setValues,
    setErrors,
    values,
  } = useForm<ProductForm>({
    validationSchema: yup.object({
      id: yup.string().optional(),
      name: requiredText('El nombre del producto es obligatorio')
        .concat(noEmojis('El nombre no debe contener emojis'))
        .min(3, 'Debe contener al menos 3 caracteres'),
      sku: yup
        .string()
        .required('El SKU es obligatorio')
        .matches(/^[A-Z0-9-]+$/, 'Formato de SKU inválido'),
      price: requiredNumber(
        'El precio es obligatorio',
        'Debe ser un número válido',
        0.01,
      ),
      category_id: yup.string().required('Selecciona una categoría'),
      active: yup.boolean().default(true),
    }),
    initialValues: {
      name: '',
      sku: '',
      price: 0,
      category_id: '',
      active: true,
    },
  });

  const [name, nameAttrs] = defineField('name');
  const [sku, skuAttrs] = defineField('sku');
  const [price, priceAttrs] = defineField('price');
  const [categoryId, categoryIdAttrs] = defineField('category_id');
  const [active, activeAttrs] = defineField('active');

  return {
    name,
    nameAttrs,
    sku,
    skuAttrs,
    price,
    priceAttrs,
    categoryId,
    categoryIdAttrs,
    active,
    activeAttrs,
    errors,
    handleSubmit,
    resetForm,
    setValues,
    setErrors,
    values,
  };
}
```

---

## 4. Consumo en el Modal Desacoplado (`ProductFormModal.vue`)

```vue
<script setup lang="ts">
import { inject } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { Button } from 'primevue';

import productServices from '../services/product.services';
import type { UseProductReturn } from '../composables/useProduct';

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

const emit = defineEmits<{ close: [] }>();

const composable = inject<UseProductReturn>('useProduct');
if (!composable) {
  throw new Error('useProduct no fue provisto');
}
const {
  name,
  nameAttrs,
  sku,
  skuAttrs,
  price,
  priceAttrs,
  categoryId,
  categoryIdAttrs,
  active,
  activeAttrs,
  errors,
  handleSubmit,
  resetForm,
  addMutation,
  updateMutation,
} = composable;

// Catálogos SIEMPRE consumidos desde el backend vía TanStack Query (nunca arrays quemados)
const { data: categories } = useQuery({
  queryKey: ['product-categories'],
  queryFn: async () => (await productServices.getCategories()).data.data.data,
});

const onSubmit = handleSubmit(async formData => {
  if (props.modalState.mode === 'add') {
    await addMutation.mutateAsync(formData);
  } else if (
    props.modalState.mode === 'edit' &&
    props.modalState.selectedItem
  ) {
    await updateMutation.mutateAsync({
      id: props.modalState.selectedItem,
      form: formData,
    });
  }
  handleClose();
});

const handleClose = () => {
  resetForm();
  emit('close');
};
</script>

<template>
  <AppModal
    v-model:visible="props.modalState.show"
    :title="props.modalState.title"
    :description="props.modalState.description"
    @hide="handleClose"
  >
    <div class="w-full space-y-4 py-2">
      <form
        @submit.prevent="onSubmit"
        class="grid grid-cols-1 items-start gap-x-4 gap-y-5 sm:grid-cols-2 md:grid-cols-6"
      >
        <AppInputText
          v-model="name"
          v-bind="nameAttrs"
          label="Nombre del Producto"
          placeholder="Ej. Teclado Mecánico"
          :error-messages="errors.name"
          :disabled="props.modalState.isReadonly"
          class="md:col-span-6"
        />

        <AppInputText
          v-model="sku"
          v-bind="skuAttrs"
          label="Código SKU"
          placeholder="Ej. TEC-001"
          :error-messages="errors.sku"
          :disabled="props.modalState.isReadonly"
          class="md:col-span-3"
        />

        <AppInputMoney
          v-model="price"
          v-bind="priceAttrs"
          label="Precio"
          :error-messages="errors.price"
          :disabled="props.modalState.isReadonly"
          class="md:col-span-3"
        />

        <AppSelect
          v-model="categoryId"
          v-bind="categoryIdAttrs"
          label="Categoría"
          :options="categories ?? []"
          optionLabel="name"
          optionValue="id"
          placeholder="Selecciona categoría"
          :error-messages="errors.category_id"
          :disabled="props.modalState.isReadonly"
          class="md:col-span-6"
        />

        <div class="flex items-center gap-2 md:col-span-6">
          <AppCheckBox
            v-model="active"
            v-bind="activeAttrs"
            binary
            label="Producto Activo"
            :disabled="props.modalState.isReadonly"
          />
        </div>

        <div class="mt-4 flex justify-end gap-2 md:col-span-6">
          <Button
            label="Cancelar"
            variant="text"
            severity="secondary"
            @click="handleClose"
          />
          <Button
            v-if="!props.modalState.isReadonly"
            type="submit"
            :label="props.modalState.mode === 'add' ? 'Registrar' : 'Actualizar'"
            :loading="
              addMutation.isPending.value || updateMutation.isPending.value
            "
          />
        </div>
      </form>
    </div>
  </AppModal>
</template>
```

---

## 5. Validación

Al culminar la creación o edición del formulario:

```bash
npm run check        # eslint src tests && vue-tsc -b --noEmit && vitest run
```

Agregar o actualizar pruebas unitarias de las reglas Yup en `tests/unit/validation-rules.spec.ts` cuando se modifiquen límites o requeridos, y asegurar que todas las propiedades del formulario estén estrictamente tipadas sin `any`.

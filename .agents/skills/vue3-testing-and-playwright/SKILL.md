---
name: vue3-testing-and-playwright
description: Use this skill when creating or modifying Vitest unit tests, API contract tests against hexagonal_template_nestjs, or Playwright E2E tests (PrimeVue 5 Select/Dialog/DataTable, Vee-Validate forms, strict network interception, traces and --ui mode) in vue-3-template.
---

# Testing con Vitest y Playwright + Contratos API (Vue 3)

Guía paso a paso con plantillas listas para adaptar en `vue-3-template`. Reglas normativas: `AGENTS.md` (sección 11) y `.gemini/rules/testing-and-contracts.md`. Fuente de verdad del contrato: `hexagonal_template_nestjs`.

> Antes de copiar un fragmento, abre `tests/contracts/backend-contract.registry.ts`, `tests/e2e/helpers/contract-mock.ts` y `tests/e2e/fixtures/auth.fixture.ts` para usar **sus nombres e interfaces exactas**; los helpers mostrados abajo ilustran el patrón.

---

## 1. Layout de Pruebas y Scripts

| Ruta | Contenido |
| :--- | :--- |
| `tests/setup/vitest.setup.ts` | Pinia activa (`createPinia`/`setActivePinia`), stub de `crypto.randomUUID`, limpieza de `localStorage` |
| `tests/unit/` | Vitest: utilidades, stores Pinia, RBAC, validaciones Yup, interceptores `httpClient` |
| `tests/contracts/` | `backend-contract.registry.ts` + `*.contract.spec.ts` (100% de `*.services.ts`) |
| `tests/e2e/` | Playwright: `helpers/contract-mock.ts`, `fixtures/auth.fixture.ts`, `*.spec.ts` |

| Script | Uso |
| :--- | :--- |
| `npm run test` / `test:watch` / `test:ui` | Vitest (unit + contratos) |
| `npm run test:unit` / `test:contracts` | Subconjuntos de Vitest |
| `npm run test:e2e` / `test:e2e:ui` / `test:e2e:headed` / `test:e2e:report` | Playwright headless / visual `--ui` / con navegador / reporte HTML |
| `npm run check` | `eslint src tests && vue-tsc -b --noEmit && vitest run` |
| `npm run check:full` | `npm run check && npm run test:e2e` |

---

## 2. Plantilla: Test Unitario (Pinia, interceptores, validaciones)

```ts
// tests/unit/validation-rules.spec.ts
import { describe, expect, it } from 'vitest';

import { passwordValidation } from '@/core/utils/validationRules';

describe('passwordValidation (alineado con RegisterValidatorDto)', () => {
  it.each([
    ['Abcdef1!', true],
    ['abcdef1!', false], // sin mayúscula
    ['ABCDEF1!', false], // sin minúscula
    ['Abcdefg!', false], // sin dígito
    ['Abcdefg1', false], // sin símbolo
    ['Ab1!', false], // < 8 caracteres
    [`Ab1!${'x'.repeat(147)}`, false], // > 150 caracteres
  ])('%s => %s', async (value, valid) => {
    expect(await passwordValidation().isValid(value)).toBe(valid);
  });
});
```

```ts
// tests/unit/auth-store.spec.ts (Store Pinia)
import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

import { useAuthStore } from '@/core/store';

describe('useAuthStore', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('closeSession limpia el estado de autenticación', () => {
    const store = useAuthStore();
    store.closeSession();
    expect(store.isAuthenticated).toBe(false);
  });
});
```

Para probar interceptores de `httpClient`, inyectar un adapter de Axios tipado (`httpClient.defaults.adapter = async config => ({ ... })`) sin usar `any`, verificando:
- Inyección de `Authorization: Bearer <token>`.
- `Idempotency-Key` en `POST`/`PUT` y exclusiones (`auth/*`, `FormData`).
- Manejo de `401` con single-flight refresh + único reintento + cierre de sesión si falla.
- Normalización de `ErrorResponse` con `message: string | string[]`.

---

## 3. Plantilla: Test de Contrato Estricto (`tests/contracts/`)

Cada función de servicio se ejecuta contra un adapter de `httpClient` que valida la petición real frente a `backend-contract.registry.ts` y responde con el sobre REST exacto del backend (`SuccessResponseDto`, `HttpPaginatedResponseDto` con `data: T[]` + `meta: Pagination`, `HttpCursorPaginatedResponseDto` con `data: T[]` + `meta: CursorPaginationMeta`).

```ts
// tests/contracts/admin.contract.spec.ts
import { beforeEach, describe, expect, it } from 'vitest';

import { httpClient } from '@/core/utils/httpClient';
import adminServices from '@/modules/admin/services/admin.services';

import { paginatedEnvelope, validateRequest } from './backend-contract.registry';

import type { InternalAxiosRequestConfig } from 'axios';

const captured: InternalAxiosRequestConfig[] = [];

beforeEach(() => {
  captured.length = 0;
  httpClient.defaults.adapter = async config => {
    captured.push(config);
    const check = validateRequest({
      method: config.method ?? 'get',
      url: config.url ?? '',
      params: config.params,
      data: config.data,
    });
    // Simula ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })
    if (!check.ok) {
      return Promise.reject({
        response: { status: 400, data: { statusCode: 400, message: check.errors } },
        config,
      });
    }
    return {
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      data: paginatedEnvelope(check.route, []),
    };
  };
});

describe('GET identity/users', () => {
  it('envía `name` en query (no `filter_name`)', async () => {
    await adminServices.getUsers({ page: 1, per_page: 10, name: 'ana' });
    expect(captured[0]?.params).toEqual({ page: 1, per_page: 10, name: 'ana' });
  });

  it('rechaza query params fuera de GetUsersQueryDto', () => {
    const check = validateRequest({
      method: 'get',
      url: 'identity/users',
      params: { filter_name: 'ana' },
    });
    expect(check.ok).toBe(false);
  });
});
```

Checklist por endpoint: path exacto (sin slashes sobrantes), verbo, query params whitelisted, body sin propiedades prohibidas (p. ej. `PUT catalogs/document-prefixes/:id` sin `code`), campos requeridos presentes, sobre correcto (paginado `data[]` + `meta.total_pages`, cursor `data[]` + `meta.next_cursor`, `SuccessResponseDto`, arreglo plano) y test de regresión explícito por cada desajuste corregido.

---

## 4. Plantilla: Test E2E con Playwright (`tests/e2e/`)

```ts
// tests/e2e/catalogs-crud.spec.ts
import { expect, test } from './fixtures/auth.fixture';

test.describe('Catálogo de prefijos de documento', () => {
  test('edita un registro sin enviar `code` (UpdateDocumentPrefixDto)', async ({
    authedPage: page,
    contractMock,
  }) => {
    await page.goto('/catalogs/document-prefixes');

    const row = page.getByRole('row', { name: /DNI/ });
    await row.getByRole('button', { name: 'Editar' }).click();

    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Descripción').fill('Documento Nacional');

    const putRequest = page.waitForRequest(
      req => req.url().includes('/api/v1/catalogs/document-prefixes/') && req.method() === 'PUT',
    );
    await dialog.getByRole('button', { name: 'Actualizar' }).click();

    expect((await putRequest).postDataJSON()).not.toHaveProperty('code');
    await expect(dialog).toBeHidden();
    expect(contractMock.violations).toEqual([]);
  });
});
```

### 4.1 Manejo de PrimeVue 5

| Componente | Estrategia recomendada |
| :--- | :--- |
| `AppSelect` / `Select` | `await page.getByRole('combobox', { name: 'Rol' }).click(); await page.getByRole('option', { name: 'Admin' }).click();` |
| `AppMultiSelect` | Abrir el multiselect y seleccionar cada `getByRole('option', { name })`; cerrar con `Escape` si cubre otros campos |
| `AppModal` / `Dialog` | `const dialog = page.getByRole('dialog'); await expect(dialog).toBeVisible();` y consultar siempre dentro de `dialog` |
| `AppDataTable` + `AppSkeleton` | Esperar `await expect(page.getByRole('table')).toBeVisible()`; localizar filas con `getByRole('row', { name })` |
| `AppPaginator` | Pulsar `getByRole('button', { name: 'Next Page' })` y sincronizar con `page.waitForResponse(...)` (`page=2`) |
| `Toast` / `AppAlert` | Afirmar por rol/texto: `await expect(page.getByRole('alert')).toContainText('...')` |

### 4.2 Formularios Vee-Validate

- Localizar inputs mediante `getByLabel(...)` (`AppInput*` conecta `label` e `id`).
- Cubrir validación negativa: enviar con campos requeridos vacíos o inválidos y verificar los mensajes de error visibles.
- Verificar en el request capturado que el body cumple el DTO del backend.

### 4.3 Interceptación estricta, trazas y modo `--ui`

- `tests/e2e/helpers/contract-mock.ts` valida toda petición a `**/api/v1/**` y emite cabeceras `X-Total-Count` y `Link` en respuestas paginadas/cursor; las desviaciones responden `400` y quedan registradas para fallar el test.
- Modo backend real: `PLAYWRIGHT_USE_REAL_API=true PLAYWRIGHT_TEST_USER=<usuario> PLAYWRIGHT_TEST_PASSWORD=<clave> npm run test:e2e`.
- Modo visual interactivo: `npm run test:e2e:ui` (depuración paso a paso con snapshots DOM y red) o `npm run test:e2e:headed`.
- Reportes y trazas: `npm run test:e2e:report` o `npx playwright show-trace test-results/<carpeta>/trace.zip`.
- **Prohibido `page.waitForTimeout()`**; usar siempre aserciones web-first, `waitForResponse` o `expect.poll`.

---

## 5. Validación

```bash
npm run check
npm run test:e2e
```

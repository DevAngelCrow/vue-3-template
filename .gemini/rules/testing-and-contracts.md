# Regla Obligatoria: Testing y Contratos API (`vue-3-template`)

Esta regla es permanente y obligatoria para todo asistente y desarrollador que modifique servicios, composables, interfaces, esquemas Yup o vistas en `vue-3-template`. Complementa `AGENTS.md` (sección 11) y `project-standards.md`.

> Fuente de verdad del contrato HTTP: `hexagonal_template_nestjs` (DTOs `class-validator`, `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`, `RouterModule`, sobres de respuesta). **Nunca modificar el backend** sin autorización explícita del usuario.

---

## 1. Checklist ANTES de crear o editar servicios / composables

- [ ] Abrir el controller y los DTOs del backend (`Get*QueryDto`, `Create*Dto`, `Update*Dto`, `*HttpDto`) del endpoint.
- [ ] Confirmar path exacto (sin slash inicial/final; `catalogs/`, `storage/`, `audit/` son los únicos prefijos de `RouterModule`; IAM sin prefijo), verbo y si exige autenticación/permisos.
- [ ] Enviar **solo** query params y campos de body declarados en el DTO (`forbidNonWhitelisted: true` => `400`). `Update*Dto` suele omitir campos de `Create*Dto` (p. ej. `code` en `document-prefixes`): destructurarlos antes del `PUT`.
- [ ] Mapear filtros de UI (`filter_name`, `status`) a los nombres exactos del DTO (`name`, `active`, `id_status`, etc.) antes de invocar `httpClient`.
- [ ] Alinear Yup con el DTO: requeridos, `@MaxLength`/`@MinLength`, `@IsBoolean`, tipos de archivo/tamaño, contraseña `8..150` con mayúscula + minúscula + dígito + símbolo. Nunca enviar `null`/`undefined` donde el DTO exige `string`/`boolean`.
- [ ] Tipar la respuesta con el sobre real: `ApiResponseGeneric<T>` (`{ statusCode, data: T[], meta: Pagination, message, timestamp? }` con `total_pages`, `has_next_page`, `has_previous_page` + cabeceras `X-Total-Count` y `Link`), cursor (`ApiCursorResponseGeneric<T>` con `data: T[]` y `meta: { next_cursor, limit, has_next_page }` + cabecera `Link`), `ApiPostResponse<T>`, o arreglo plano (solo `catalogs/document-prefixes`, `catalogs/countries/public`, `catalogs/geographic-divisions/public`). `GET security/routes` y `GET catalogs/global-statuses` **siempre** son paginados (`per_page` máx. `100`).
- [ ] `ErrorResponse.message` es `string | string[]`.
- [ ] `POST`/`PUT` (excepto `auth/*` y `FormData`) llevan `Idempotency-Key` automático desde `httpClient`; no duplicarlo en servicios.

---

## 2. Requisitos mínimos de pruebas por feature / PR

| Capa | Ubicación | Obligatorio cuando... |
| :--- | :--- | :--- |
| Unit (Vitest) | `tests/unit/*.spec.ts` | Se crea/modifica utilidad, store Pinia, validación Yup, RBAC o interceptor |
| Contrato (Vitest) | `tests/contracts/*.contract.spec.ts` + `backend-contract.registry.ts` | Se crea/modifica **cualquier** función de `*.services.ts` (100% de endpoints) |
| E2E (Playwright) | `tests/e2e/*.spec.ts` | Se crea/modifica un flujo crítico (auth, RBAC, CRUD de módulo, perfil/sesiones) |

- Al agregar un endpoint: (1) registrarlo en `tests/contracts/backend-contract.registry.ts`, (2) escribir test de contrato (caso feliz + rechazo de query/body no permitido), (3) añadir/ajustar spec E2E del flujo si es flujo crítico.
- Al corregir un desajuste de contrato: añadir primero un test de regresión que falle con el bug anterior.
- Prohibido `.skip`, `.only`, `test.fixme` sin justificación escrita, `any`, `as any` y mocks que devuelvan JSON arbitrario sin validar contra el registro.
- Los tests viven bajo `tests/` e importan código productivo con alias `@/` → `src/`; usar `import type` para tipos.

---

## 3. Reglas anti-flakiness de Playwright

1. Selectores en orden de preferencia: `getByRole` → `getByLabel` → `getByText` → `data-testid` semántico. Prohibidos selectores CSS/XPath posicionales o frágiles.
2. **Prohibido `page.waitForTimeout()`**. Usar aserciones web-first (`expect(locator).toBeVisible()`), `page.waitForResponse()` o `expect.poll()`.
3. PrimeVue 5:
   - `Select` / `AppSelect`: `getByRole('combobox', { name })` + `getByRole('option', { name })`.
   - `Dialog` / `AppModal`: `getByRole('dialog')` y acotar búsquedas dentro del diálogo.
   - `DataTable` / `AppDataTable`: `getByRole('row', { name })`.
4. Cada test es independiente; autenticar mediante `tests/e2e/fixtures/auth.fixture.ts` (no repetir el flujo de login en cada spec CRUD).
5. Depurar con `npm run test:e2e:ui` / `npm run test:e2e:headed`; inspeccionar traces y `playwright-report/` antes de ajustar timeouts.

---

## 4. Modo híbrido de API en Playwright

- **Por defecto (determinista, sin DB ni Redis)**: `tests/e2e/helpers/contract-mock.ts` intercepta `**/api/v1/**`, valida path, verbo, `Idempotency-Key`, query params permitidos y body (responde `400` ante propiedades extra, replicando `ValidationPipe`) y devuelve sobres exactos del backend junto con cabeceras `X-Total-Count` y `Link` en respuestas paginadas.
- **Backend real (opcional)**: `PLAYWRIGHT_USE_REAL_API=true` con `PLAYWRIGHT_API_URL`, `PLAYWRIGHT_TEST_USER`, `PLAYWRIGHT_TEST_PASSWORD`. El mock se desactiva automáticamente. Los specs deben ser compatibles con ambos modos y nunca incluir credenciales reales en código.

---

## 5. Quality gate de cierre

```bash
npm run check        # eslint src tests && vue-tsc -b --noEmit && vitest run
npm run test:e2e     # Playwright headless (Chromium)
npm run check:full   # npm run check && npm run test:e2e
```

Una tarea no está terminada si cualquiera de estos comandos falla. Para una verificación independiente usar el agente `.agents/agents/qa-contract-verifier.md`.

---
name: fullstack-contract-sync
description: Use this skill when the user wants to synchronize or auto-generate frontend TypeScript interfaces, forms, and Axios HTTP services in vue-3-template from backend NestJS DTOs, controllers, or OpenAPI contracts in hexagonal_template_nestjs.
---

# Sincronizador de Contratos Fullstack (NestJS -> Vue 3)

Esta habilidad guía la sincronización rigurosa de contratos de datos entre `hexagonal_template_nestjs` y `vue-3-template`, evitando discrepancias de nombres de propiedades, tipos de datos o endpoints HTTP.

---

## 1. Mapeo Conceptual de Tipos

| En `hexagonal_template_nestjs`    | En `vue-3-template`               | Archivo Destino en Vue 3                                          |
| :-------------------------------- | :-------------------------------- | :---------------------------------------------------------------- |
| `[Entidad]HttpDto` (Salida)       | `[Entidad]Item` (Interface)       | `src/modules/<modulo>/interfaces/<entidad>.response.interface.ts` |
| `Create[Entidad]Dto` (Entrada)    | `[Entidad]Form` (Interface)       | `src/modules/<modulo>/interfaces/<entidad>.form.interface.ts`     |
| `Get[Entidad]QueryDto` (Filtros)  | `FilterType`                      | `src/modules/<modulo>/composables/use[Entidad].ts`                |
| Métodos del `[Entidad]Controller` | Funciones del `[entidad]Services` | `src/modules/<modulo>/services/<entidad>.services.ts`             |
| Ruta `@Controller('slug')`        | Prefijo de URL en `httpClient`    | `src/modules/<modulo>/services/<entidad>.services.ts`             |

---

## 2. Procedimiento de Sincronización

### Paso 1: Inspeccionar el Endpoint y DTOs en NestJS

1. Abrir `src/modules/<modulo>/infrastructure/controllers/<entidad>.controller.ts`.
   - Identificar el prefijo `@Controller('slug')`.
   - Identificar las rutas `@Get()`, `@Post()`, `@Put(':id')`, `@Patch(':id')`, `@Delete(':id')`.
2. Abrir los DTOs en `src/modules/<modulo>/infrastructure/dtos/`:
   - DTO de entrada: `validators/<entidad>/create-<entidad>.dto.ts`
   - DTO de salida: `http/<entidad>-http.dto.ts`

### Paso 2: Generar las Interfaces en Vue 3

Crear en `vue-3-template/src/modules/<modulo>/interfaces/`:

1. `<entidad>.response.interface.ts`:
   - Mapear cada propiedad de `[Entidad]HttpDto` a tipos TypeScript puros (`string`, `number`, `boolean`, `Date`).
   - Evitar tipos `any`.

2. `<entidad>.form.interface.ts`:
   - Mapear las propiedades del `Create[Entidad]Dto`.
   - Si tiene `id`, marcarlo como opcional `id?: string;`.

### Paso 3: Generar el Servicio HTTP en Vue 3

Crear en `vue-3-template/src/modules/<modulo>/services/<entidad>.services.ts`:

- Importar `httpClient` desde `@/core/utils/httpClient`.
- Retornar `Promise<ApiResponseGeneric<Item>>` para listados paginados (`{ statusCode, data: Item[], meta: Pagination, message, timestamp? }`).
- Retornar `Promise<ApiPostResponse<Item>>` o `Promise<ApiPostResponse<null>>` para mutaciones.

### Paso 4: Generar las Query Keys y Composable

En `vue-3-template/src/modules/<modulo>/composables/use[Entidad].ts`:

- Inicializar `createQueryKeys('slug-entidad')`.
- Enlazar la mutación `onSuccess` con la invalidación de la query key `[entidad]Keys.all`.

### Paso 5 (OBLIGATORIO): Registrar y Probar el Contrato

1. Registrar cada endpoint nuevo o modificado en `tests/contracts/backend-contract.registry.ts` (path, verbo, query params whitelisted, campos requeridos/prohibidos del body, sobre de respuesta).
2. Crear o actualizar el test en `tests/contracts/*.contract.spec.ts` ejecutando la función del servicio contra el registro, incluyendo casos de rechazo ante parámetros o campos no permitidos.
3. Si el endpoint pertenece a un flujo crítico (auth, RBAC, CRUD principal, perfil/sesiones), cubrirlo también en `tests/e2e/` usando `helpers/contract-mock.ts` y `fixtures/auth.fixture.ts`.
4. Plantillas detalladas en `.agents/skills/vue3-testing-and-playwright/SKILL.md`.

---

## 2.1 Reglas del Contrato del Backend (Obligatorias)

| Regla en `hexagonal_template_nestjs` | Implicación en `vue-3-template` |
| :--- | :--- |
| `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` | Query params y body deben contener **solo** campos declarados en el DTO; un campo extra provoca `400 Bad Request`. Mapear filtros UI (`filter_name` → `name`) en el servicio/composable. |
| `Update*Dto` puede omitir campos de `Create*Dto` (ej. `code` en `document-prefixes`) | Destructurar y excluir los campos omitidos antes de enviar el `PUT`/`PATCH`. |
| `@IsNotEmpty()`, `@IsString()`, `@IsBoolean()`, `@MaxLength(n)` | Alinear el esquema Yup y los valores iniciales; nunca enviar `null`/`undefined` donde el DTO exige string/boolean. |
| Prefijos `RouterModule` solo en `catalogs/`, `storage/`, `audit/` | IAM (`identity/`, `security/`, `auth/`, `profile/`) no tiene prefijo adicional. Paths sin slash inicial ni final (`'security/routes'`). |
| `SuccessResponseDto<T>` | `{ statusCode, data: T, message, timestamp? }` (mutaciones: `ApiPostResponse<T>`; logout: `ApiPostResponse<null>`). |
| `HttpPaginatedResponseDto<T>` | `{ statusCode, data: T[], meta: { current_page, per_page, total_items, total_pages, has_next_page, has_previous_page }, message, timestamp? }` + cabeceras `X-Total-Count` y `Link` (`ApiResponseGeneric<T>`, `per_page` máx. `100`). Siempre paginados: `GET security/routes`, `GET catalogs/global-statuses`. |
| `HttpCursorPaginatedResponseDto<T>` | `{ statusCode, data: T[], meta: { next_cursor: string \| null, limit, has_next_page }, message, timestamp? }` + cabecera `Link` (`ApiCursorResponseGeneric<T>`, ej. `catalogs/geographic-divisions/cursor`). |
| Arreglos planos en `SuccessResponseDto.data` | Solo `catalogs/document-prefixes`, `catalogs/countries/public` y `catalogs/geographic-divisions/public`. |
| `HttpExceptionFilter` | `ErrorResponse.message: string \| string[]`. |

---

## 3. Validación

Ejecutar en ambos proyectos:

```bash
# En hexagonal_template_nestjs
npm run check

# En vue-3-template
npm run check        # eslint src tests && vue-tsc -b --noEmit && vitest run (unit + contratos)
npm run test:e2e     # Playwright E2E (o npm run check:full para ambos)
```

Un cambio de servicio sin cobertura en `tests/contracts/` se considera incompleto. Garantizar que no existan discrepancias entre los modelos salientes del backend y los entrantes del frontend.

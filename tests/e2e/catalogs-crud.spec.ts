import { expect, test } from '@playwright/test';

import type { ApiResponseGeneric } from '@/core/services/interfaces/apiResponseGeneric.interface';
import type { CountryResponse } from '@/modules/catalogs/interfaces/country.response.interface';

import {
  buildPaginatedEnvelope,
  buildSuccessEnvelope,
} from '../contracts/backend-contract.registry';
import { setupAuthenticatedSession } from './fixtures/auth.fixture';
import { isRealApiMode } from './helpers/contract-mock';

test.describe('Catalogs CRUD flows (Document Prefixes P0 #4 & Countries)', () => {
  test('creates and updates a document prefix without sending `code` on PUT (P0 #4)', async ({
    page,
  }) => {
    test.skip(isRealApiMode(), 'Deterministic document-prefixes mock test');

    const prefixes = [
      {
        id: 'dp-1',
        code: 'DOCUMENT',
        prefix: 'DOC',
        name: 'Serie General',
        description: 'Documentos internos',
        entity_target: 'ctl_document_prefix',
        current_year: 2026,
        current_value: 10,
        padding: 4,
        reset_yearly: true,
        separator: '-',
        next_preview: 'DOC-2026-0011',
        active: true,
      },
    ];

    const { requests } = await setupAuthenticatedSession(page, {
      handlers: {
        'catalogs.documentPrefixes.list': () => ({
          body: buildSuccessEnvelope(prefixes),
        }),
        'catalogs.documentPrefixes.create': req => {
          const payload = req.body as Record<string, unknown>;
          const created = {
            id: 'dp-2',
            code: String(payload['code'] || 'INVOICE'),
            prefix: String(payload['prefix'] || 'INV'),
            name: String(payload['name'] || 'Facturas'),
            description: String(payload['description'] || ''),
            entity_target: String(payload['entity_target'] || 'invoices'),
            current_year: 2026,
            current_value: Number(payload['current_value'] ?? 0),
            padding: Number(payload['padding'] ?? 4),
            reset_yearly: Boolean(payload['reset_yearly'] ?? true),
            separator: String(payload['separator'] || '-'),
            next_preview: 'INV-2026-0001',
            active: true,
          };
          prefixes.push(created);
          return { status: 201, body: buildSuccessEnvelope(created, 201) };
        },
        'catalogs.documentPrefixes.update': req => {
          const payload = req.body as Record<string, unknown>;
          prefixes[0] = {
            ...prefixes[0],
            name: String(payload['name'] || prefixes[0].name),
            prefix: String(payload['prefix'] || prefixes[0].prefix),
          };
          return { body: buildSuccessEnvelope(prefixes[0]) };
        },
        'catalogs.documentPrefixes.toggleStatus': req => {
          const id = req.path.split('/')[2];
          const target = prefixes.find(p => p.id === id);
          if (target) {
            target.active = !target.active;
          }
          return { body: buildSuccessEnvelope(target ?? prefixes[0]) };
        },
      },
    });

    await page.goto('/catalogs/document-prefixes');
    await expect(page.getByText('DOCUMENT', { exact: true })).toBeVisible();

    // Edit existing prefix -> verify PUT does not include `code`
    await page.locator('button .pi-pencil').first().click();
    await page
      .getByLabel('Nombre de la Serie (ej. Serie General de Documentos)*')
      .fill('Serie General Actualizada');
    await page.getByRole('button', { name: 'Guardar Cambios' }).click();

    await expect
      .poll(() =>
        requests.some(r => r.specId === 'catalogs.documentPrefixes.update'),
      )
      .toBe(true);

    const putCall = requests.find(
      r => r.specId === 'catalogs.documentPrefixes.update',
    )!;
    expect(putCall.body).not.toHaveProperty('code');
    expect(putCall.body).not.toHaveProperty('id');
    await expect(page.getByText('Serie General Actualizada')).toBeVisible();

    // Create new prefix -> verify POST includes `code`
    await page.getByRole('button', { name: 'Agregar Serie' }).click();
    await page
      .getByLabel('Código Programático (ej. DOCUMENT)*')
      .fill('INVOICE');
    await page.getByLabel('Acrónimo / Prefijo visible (ej. DOC)*').fill('INV');
    await page
      .getByLabel('Nombre de la Serie (ej. Serie General de Documentos)*')
      .fill('Facturas Electrónicas');
    await page
      .getByLabel('Tabla / Entidad Destino (ej. ctl_document_prefix)*')
      .fill('invoices');
    await page.getByRole('button', { name: 'Crear Serie' }).click();

    await expect
      .poll(() =>
        requests.some(r => r.specId === 'catalogs.documentPrefixes.create'),
      )
      .toBe(true);
    await expect(page.getByText('INVOICE', { exact: true })).toBeVisible();

    // Toggle status on created prefix -> PATCH .../status
    const invoiceRow = page.getByRole('row', { name: /INVOICE/ });
    await invoiceRow.locator('button:has(.pi-trash)').click();
    const confirmDialog = page.getByRole('dialog');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Confirmar' }).click();

    await expect
      .poll(() =>
        requests.some(
          r => r.specId === 'catalogs.documentPrefixes.toggleStatus',
        ),
      )
      .toBe(true);
    await expect(invoiceRow).toContainText('Inactivo');
  });

  test('lists and filters countries with valid contract params', async ({
    page,
  }) => {
    test.skip(isRealApiMode(), 'Deterministic countries catalog mock test');

    const countries = [
      {
        id: 'c-1',
        name: 'El Salvador',
        abbreviation: 'SLV',
        code: 'SV',
        iso2: 'SV',
        phone_code: '503',
        phone_mask: '9999-9999',
        active: true,
      },
      {
        id: 'c-2',
        name: 'Guatemala',
        abbreviation: 'GTM',
        code: 'GT',
        iso2: 'GT',
        phone_code: '502',
        phone_mask: '9999-9999',
        active: true,
      },
    ];

    const { requests } = await setupAuthenticatedSession(page, {
      handlers: {
        'catalogs.countries.list': req => {
          const filterName = req.query['filter_name'];
          const filtered = filterName
            ? countries.filter(c =>
                c.name.toLowerCase().includes(filterName.toLowerCase()),
              )
            : countries;
          return { body: buildPaginatedEnvelope(filtered) };
        },
      },
    });

    await page.goto('/catalogs/countries');
    await expect(page.getByText('El Salvador')).toBeVisible();
    await expect(page.getByText('Guatemala')).toBeVisible();

    await page.getByLabel('Buscar...').fill('Guatemala');
    await page.getByRole('button', { name: 'Buscar' }).click();

    await expect
      .poll(() =>
        requests.some(
          r =>
            r.specId === 'catalogs.countries.list' &&
            r.query['filter_name'] === 'Guatemala',
        ),
      )
      .toBe(true);
    await expect(page.getByText('Guatemala')).toBeVisible();
    await expect(page.getByText('El Salvador')).toBeHidden();
  });

  test('validates countries pagination headers, AppPaginator navigation, Limpiar reset, and modal CRUD', async ({
    page,
  }) => {
    test.skip(
      isRealApiMode(),
      'Deterministic countries CRUD & pagination mock',
    );

    const countries: CountryResponse[] = [
      {
        id: 'c-1',
        name: 'El Salvador',
        abbreviation: 'SLV',
        code: '503',
        iso2: 'SV',
        phone_code: '503',
        phone_mask: '9999-9999',
        active: true,
      },
      {
        id: 'c-2',
        name: 'Guatemala',
        abbreviation: 'GTM',
        code: '502',
        iso2: 'GT',
        phone_code: '502',
        phone_mask: '9999-9999',
        active: true,
      },
      ...Array.from({ length: 10 }, (_, idx) => ({
        id: `c-${idx + 3}`,
        name: `País Demo ${idx + 3}`,
        abbreviation: `PD${idx + 3}`,
        code: `${600 + idx}`,
        iso2: `P${String.fromCharCode(65 + idx)}`,
        phone_code: `${600 + idx}`,
        phone_mask: '9999-9999',
        active: true,
      })),
    ];

    const { requests } = await setupAuthenticatedSession(page, {
      handlers: {
        'catalogs.countries.list': req => {
          const pageNum = Number(req.query['page'] || 1);
          const perPage = Number(req.query['per_page'] || 10);
          const filterName = (req.query['filter_name'] || '').toLowerCase();
          const filtered = filterName
            ? countries.filter(c => c.name.toLowerCase().includes(filterName))
            : countries;
          const start = (pageNum - 1) * perPage;
          const slice = filtered.slice(start, start + perPage);
          return {
            body: buildPaginatedEnvelope(slice, {
              page: pageNum,
              per_page: perPage,
              total_items: filtered.length,
            }),
          };
        },
        'catalogs.countries.create': req => {
          const payload = req.body as Record<string, unknown>;
          const created: CountryResponse = {
            id: 'c-created-1',
            name: String(payload['name']),
            abbreviation: String(payload['abbreviation']),
            code: String(payload['code']),
            iso2: String(payload['iso2']),
            phone_code: String(payload['phone_code']),
            phone_mask: String(payload['phone_mask'] ?? ''),
            active: true,
          };
          countries.unshift(created);
          return { status: 201, body: buildSuccessEnvelope(created, 201) };
        },
        'catalogs.countries.update': req => {
          const id = req.path.split('/').pop();
          const payload = req.body as Record<string, unknown>;
          const idx = countries.findIndex(c => c.id === id);
          if (idx >= 0) {
            countries[idx] = {
              ...countries[idx],
              name: String(payload['name'] ?? countries[idx].name),
            };
            return { body: buildSuccessEnvelope(countries[idx]) };
          }
          return { body: buildSuccessEnvelope(countries[0]) };
        },
        'catalogs.countries.toggle': req => {
          const id = req.path.split('/').pop();
          const target = countries.find(c => c.id === id);
          if (target) {
            target.active = !target.active;
          }
          return { body: buildSuccessEnvelope(target ?? countries[0]) };
        },
      },
    });

    const initialPromise = page.waitForResponse(res => {
      if (
        !res.url().includes('/api/v1/catalogs/countries') ||
        res.request().method() !== 'GET'
      ) {
        return false;
      }
      return new URL(res.url()).searchParams.get('page') === '1';
    });

    await page.goto('/catalogs/countries');

    const initialResponse = await initialPromise;
    expect(initialResponse.status()).toBe(200);
    const initialBody =
      (await initialResponse.json()) as ApiResponseGeneric<CountryResponse>;
    expect(initialBody.meta.total_items).toBe(12);
    expect(initialBody.meta.total_pages).toBe(2);
    expect(initialResponse.headers()['x-total-count']).toBe('12');
    expect(initialResponse.headers()['link']).toContain('rel="first"');
    expect(initialResponse.headers()['link']).toContain('rel="next"');
    expect(initialResponse.headers()['link']).toContain('rel="last"');

    // Navigate to page 2 via AppPaginator
    const page2Promise = page.waitForResponse(res => {
      if (
        !res.url().includes('/api/v1/catalogs/countries') ||
        res.request().method() !== 'GET'
      ) {
        return false;
      }
      return new URL(res.url()).searchParams.get('page') === '2';
    });
    await page.getByRole('button', { name: 'Next Page' }).click();
    const page2Res = await page2Promise;
    expect(page2Res.headers()['link']).toContain('rel="prev"');
    await expect(page.getByText('País Demo 12')).toBeVisible();

    // Change rows-per-page (10 -> 20)
    const perPagePromise = page.waitForResponse(res => {
      if (
        !res.url().includes('/api/v1/catalogs/countries') ||
        res.request().method() !== 'GET'
      ) {
        return false;
      }
      return new URL(res.url()).searchParams.get('per_page') === '20';
    });
    await page.getByRole('combobox', { name: /rows per page/i }).click();
    await page.getByRole('option', { name: '20', exact: true }).click();
    await perPagePromise;

    // Filter and clear via Limpiar
    await page.getByLabel('Buscar...').fill('Guatemala');
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page.getByText('Guatemala')).toBeVisible();
    await expect(page.getByText('El Salvador')).toBeHidden();

    await page.getByRole('button', { name: 'Limpiar' }).click();
    await expect(page.getByLabel('Buscar...')).toHaveValue('');
    await expect(page.getByText('El Salvador')).toBeVisible();

    // Create country via modal
    await page.getByRole('button', { name: 'Agregar' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await modal.getByLabel('Ingrese el nombre del país').fill('Belice Demo');
    await modal.getByLabel('Ingrese la abreviación del país').fill('BLZD');
    const codeInput = modal.getByLabel('Ingrese el código del país');
    await codeInput.click();
    await codeInput.pressSequentially('501');
    await modal.getByLabel('Ingrese el código ISO2').fill('BZ');
    await modal.getByLabel('Ingrese el código de teléfono').fill('501');
    await modal.getByRole('button', { name: 'Guardar' }).click();

    await expect
      .poll(() => requests.some(r => r.specId === 'catalogs.countries.create'))
      .toBe(true);
    await expect(modal).toBeHidden();

    const createdRow = page.getByRole('row', { name: /Belice Demo/ });
    await expect(createdRow).toBeVisible();

    // Edit country
    await createdRow.locator('button:has(.pi-pencil)').click();
    const editModal = page.getByRole('dialog');
    await expect(editModal).toBeVisible();
    await editModal
      .getByLabel('Ingrese el nombre del país')
      .fill('Belice Editado');
    await editModal.getByRole('button', { name: 'Guardar' }).click();

    await expect
      .poll(() => requests.some(r => r.specId === 'catalogs.countries.update'))
      .toBe(true);
    await expect(editModal).toBeHidden();

    const updatedRow = page.getByRole('row', { name: /Belice Editado/ });
    await expect(updatedRow).toBeVisible();

    // Toggle status (deactivate)
    await updatedRow.locator('button:has(.pi-trash)').click();
    const confirmModal = page.getByRole('dialog');
    await expect(confirmModal).toBeVisible();
    await confirmModal.getByRole('button', { name: 'Confirmar' }).click();

    await expect
      .poll(() => requests.some(r => r.specId === 'catalogs.countries.toggle'))
      .toBe(true);
    await expect(confirmModal).toBeHidden();
  });
});

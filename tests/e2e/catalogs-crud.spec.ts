import { expect, test } from '@playwright/test';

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
});

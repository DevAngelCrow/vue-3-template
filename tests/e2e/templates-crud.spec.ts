import { expect, test } from '@playwright/test';

import type { Menu } from '@/core/interfaces/userState.store.interface';

import {
  buildPaginatedEnvelope,
  buildSuccessEnvelope,
} from '../contracts/backend-contract.registry';
import {
  DEFAULT_ADMIN_MENUS,
  setupAuthenticatedSession,
} from './fixtures/auth.fixture';
import { isRealApiMode } from './helpers/contract-mock';

const MENUS_WITH_TEMPLATES: Menu[] = [
  ...DEFAULT_ADMIN_MENUS,
  {
    id: 'menu-templates',
    name: 'Plantillas',
    description: 'Mantenimiento de plantillas',
    active: true,
    show: true,
    icon: 'pi pi-file-edit',
    uri: '/admin/templates',
    order: 3,
    title: 'Plantillas',
    parent: null,
    children: [],
    required_auth: true,
  },
];

const SAMPLE_CATEGORIES = [
  {
    id: 'cat-email',
    code: 'EMAIL',
    name: 'Correos Electrónicos',
    description: 'Plantillas de correo',
    editor_type: 'VISUAL_EMAIL',
    active: true,
  },
  {
    id: 'cat-docs',
    code: 'DOCS',
    name: 'Documentación',
    description: 'Pantallas HTML de docs',
    editor_type: 'HTML_CODE',
    active: true,
  },
];

const SAMPLE_TEMPLATES = [
  {
    id: 'tpl-email-1',
    id_category: 'cat-email',
    category_code: 'EMAIL',
    category_name: 'Correos Electrónicos',
    editor_type: 'VISUAL_EMAIL',
    code: 'VERIFY_EMAIL',
    name: 'Verificación de correo',
    description: 'Correo de bienvenida y verificación',
    subject: 'Verifica tu cuenta {{USER_NAME}}',
    html_content: null,
    design_json: null,
    default_html:
      '<div><p>Hola {{USER_NAME}}</p><a href="{{VERIFICATION_URL}}">Verificar</a></div>',
    required_variables: ['USER_NAME', 'VERIFICATION_URL'],
    optional_variables: ['APP_NAME'],
    is_system: true,
    is_customized: false,
    current_version: 0,
    active: true,
    created_at: '2026-12-06T00:00:00.000Z',
    updated_at: null,
  },
  {
    id: 'tpl-docs-1',
    id_category: 'cat-docs',
    category_code: 'DOCS',
    category_name: 'Documentación',
    editor_type: 'HTML_CODE',
    code: 'DOCS_LOGIN',
    name: 'Login de Documentación',
    description: 'Acceso a Swagger/Scalar',
    subject: null,
    html_content: null,
    design_json: null,
    default_html:
      '<form action="/api/v1/auth/login"><input type="password" /><div data-sitekey="{{TURNSTILE_SITE_KEY}}"></div><span>{{APP_NAME}}</span></form>',
    required_variables: ['APP_NAME', 'TURNSTILE_SITE_KEY'],
    optional_variables: [],
    is_system: true,
    is_customized: false,
    current_version: 0,
    active: true,
    created_at: '2026-12-06T00:00:00.000Z',
    updated_at: null,
  },
];

test.describe('Templates module CRUD & contract compliance', () => {
  test('lists templates and filters by filter_name', async ({ page }) => {
    test.skip(isRealApiMode(), 'Deterministic templates list mock test');

    const { requests } = await setupAuthenticatedSession(page, {
      menus: MENUS_WITH_TEMPLATES,
      handlers: {
        'admin.templateCategories.list': () => ({
          body: buildSuccessEnvelope(SAMPLE_CATEGORIES),
        }),
        'admin.templates.list': req => {
          const q = (req.query['filter_name'] || '').toLowerCase();
          const filtered = q
            ? SAMPLE_TEMPLATES.filter(
                t =>
                  t.name.toLowerCase().includes(q) ||
                  t.code.toLowerCase().includes(q),
              )
            : SAMPLE_TEMPLATES;
          return { body: buildPaginatedEnvelope(filtered) };
        },
      },
    });

    await page.goto('/admin/templates');
    await expect(page.getByText('VERIFY_EMAIL')).toBeVisible();
    await expect(page.getByText('DOCS_LOGIN')).toBeVisible();

    await page.getByLabel('Buscar por nombre o código...').fill('DOCS');
    await page.getByRole('button', { name: 'Buscar' }).click();

    await expect
      .poll(() =>
        requests.some(
          r =>
            r.specId === 'admin.templates.list' &&
            r.query['filter_name'] === 'DOCS',
        ),
      )
      .toBe(true);
  });

  test('edits DOCS_LOGIN via CodeMirror without sending forbidden fields', async ({
    page,
  }) => {
    test.skip(isRealApiMode(), 'Deterministic DOCS_LOGIN editor mock test');

    const { requests } = await setupAuthenticatedSession(page, {
      menus: MENUS_WITH_TEMPLATES,
      handlers: {
        'admin.templateCategories.list': () => ({
          body: buildSuccessEnvelope(SAMPLE_CATEGORIES),
        }),
        'admin.templates.get': () => ({
          body: buildSuccessEnvelope(SAMPLE_TEMPLATES[1]),
        }),
        'admin.templates.update': req => ({
          body: buildSuccessEnvelope({
            ...SAMPLE_TEMPLATES[1],
            ...(req.body as Record<string, unknown>),
            is_customized: true,
            current_version: 1,
          }),
        }),
      },
    });

    await page.goto('/admin/templates/maintenance/tpl-docs-1');
    await expect(page.getByText('Código HTML (CodeMirror 6)')).toBeVisible();

    await page
      .getByLabel('Nota de cambio de versión')
      .fill('Ajuste de texto en login docs');
    await page.getByRole('button', { name: 'Guardar nueva versión' }).click();

    await expect
      .poll(() => requests.some(r => r.specId === 'admin.templates.update'))
      .toBe(true);

    const updateReq = requests.find(
      r => r.specId === 'admin.templates.update',
    )!;
    expect(updateReq.body).not.toHaveProperty('code');
    expect(updateReq.body).not.toHaveProperty('id_category');
    expect(updateReq.body).toHaveProperty('html_content');
  });

  test('saves versions via CodeMirror, inspects TemplateVersionsModal, rolls back, and restores default', async ({
    page,
  }) => {
    test.skip(
      isRealApiMode(),
      'Deterministic template versions, rollback & restore-default mock test',
    );

    let currentTemplate: Omit<
      (typeof SAMPLE_TEMPLATES)[number],
      'html_content'
    > & {
      html_content: string | null;
    } = { ...SAMPLE_TEMPLATES[1] };
    const versions: Array<{
      id: string;
      id_template: string;
      version_number: number;
      subject: string | null;
      html_content: string;
      design_json: unknown;
      change_note: string | null;
      created_by: string | null;
      created_at: string;
    }> = [];

    const { requests } = await setupAuthenticatedSession(page, {
      menus: MENUS_WITH_TEMPLATES,
      handlers: {
        'admin.templateCategories.list': () => ({
          body: buildSuccessEnvelope(SAMPLE_CATEGORIES),
        }),
        'admin.templates.get': () => ({
          body: buildSuccessEnvelope(currentTemplate),
        }),
        'admin.templates.update': req => {
          const payload = req.body as Record<string, unknown>;
          const nextVersion = currentTemplate.current_version + 1;
          const html = String(
            payload['html_content'] ?? currentTemplate.default_html,
          );
          const note =
            typeof payload['change_note'] === 'string'
              ? payload['change_note']
              : null;
          versions.unshift({
            id: `ver-${nextVersion}`,
            id_template: currentTemplate.id,
            version_number: nextVersion,
            subject: null,
            html_content: html,
            design_json: null,
            change_note: note,
            created_by: 'admin@example.com',
            created_at: `2026-12-10T10:0${nextVersion}:00.000Z`,
          });
          currentTemplate = {
            ...currentTemplate,
            html_content: html,
            is_customized: true,
            current_version: nextVersion,
          };
          return { body: buildSuccessEnvelope(currentTemplate) };
        },
        'admin.templates.versions': req => {
          const pageNum = Number(req.query['page'] || 1);
          const perPage = Number(req.query['per_page'] || 5);
          const start = (pageNum - 1) * perPage;
          return {
            body: buildPaginatedEnvelope(
              versions.slice(start, start + perPage),
              {
                page: pageNum,
                per_page: perPage,
                total_items: versions.length,
              },
            ),
          };
        },
        'admin.templates.rollback': req => {
          const targetId = req.path.split('/').pop();
          const target = versions.find(v => v.id === targetId);
          const nextVersion = currentTemplate.current_version + 1;
          currentTemplate = {
            ...currentTemplate,
            html_content: target?.html_content ?? currentTemplate.default_html,
            is_customized: true,
            current_version: nextVersion,
          };
          return { body: buildSuccessEnvelope(currentTemplate) };
        },
        'admin.templates.restoreDefault': () => {
          currentTemplate = {
            ...SAMPLE_TEMPLATES[1],
            html_content: null,
            is_customized: false,
          };
          return { body: buildSuccessEnvelope(currentTemplate) };
        },
      },
    });

    await page.goto('/admin/templates/maintenance/tpl-docs-1');
    await expect(page.getByText('Código HTML (CodeMirror 6)')).toBeVisible();

    const cmContent = page.locator('.cm-content');
    await expect(cmContent).toBeVisible();

    // Save v1
    await cmContent.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('\n<!-- mock-v1 -->');
    await page.getByLabel('Nota de cambio de versión').fill('Versión mock 1');
    await page.getByRole('button', { name: 'Guardar nueva versión' }).click();

    await expect(page.getByText('Personalizada')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Restaurar default' }),
    ).toBeVisible();

    // Save v2
    await cmContent.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('\n<!-- mock-v2 -->');
    await page.getByLabel('Nota de cambio de versión').fill('Versión mock 2');
    await page.getByRole('button', { name: 'Guardar nueva versión' }).click();

    await expect
      .poll(
        () =>
          requests.filter(r => r.specId === 'admin.templates.update').length,
      )
      .toBe(2);

    // Open TemplateVersionsModal and rollback to v1
    await page.getByRole('button', { name: 'Versiones' }).click();
    const versionsDialog = page
      .getByRole('dialog')
      .filter({ hasText: /Historial de versiones/i });
    await expect(versionsDialog).toBeVisible();

    const v1Row = versionsDialog.getByRole('row', { name: /Versión mock 1/ });
    await expect(v1Row).toBeVisible();
    await v1Row.locator('button:has(.pi-history)').click();

    const rollbackConfirm = page
      .getByRole('dialog')
      .filter({ hasText: /Confirmar rollback de versión/i });
    await expect(rollbackConfirm).toBeVisible();
    await rollbackConfirm
      .getByRole('button', { name: 'Restaurar versión' })
      .click();

    await expect
      .poll(() => requests.some(r => r.specId === 'admin.templates.rollback'))
      .toBe(true);
    await expect(versionsDialog).toBeHidden();

    // Restore system default via ConfirmDialog
    await page.getByRole('button', { name: 'Restaurar default' }).click();
    const confirmRestore = page
      .getByRole('alertdialog')
      .or(page.getByRole('dialog'))
      .filter({ hasText: 'Restaurar plantilla default' });
    await expect(confirmRestore).toBeVisible();
    await confirmRestore
      .getByRole('button', { name: 'Restaurar default' })
      .click();

    await expect
      .poll(() =>
        requests.some(r => r.specId === 'admin.templates.restoreDefault'),
      )
      .toBe(true);
    await expect(page.getByText('Default sistema')).toBeVisible();
  });
});

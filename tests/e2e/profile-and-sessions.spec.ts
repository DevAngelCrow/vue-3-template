import { expect, test } from '@playwright/test';

import {
  buildPaginatedEnvelope,
  buildSuccessEnvelope,
  buildValidationErrorEnvelope,
} from '../contracts/backend-contract.registry';
import {
  buildAuthLoginPayload,
  setupAuthenticatedSession,
} from './fixtures/auth.fixture';
import { isRealApiMode } from './helpers/contract-mock';

test.describe('Profile & Active Sessions', () => {
  test('loads profile details and revokes an active session', async ({
    page,
  }) => {
    test.skip(isRealApiMode(), 'Deterministic profile & sessions mock test');

    let sessions = [
      {
        id: '22222222-2222-4222-8222-222222222222',
        created_at: '2026-01-01T10:00:00.000Z',
        last_used_at: '2026-01-02T12:00:00.000Z',
        expired_at: '2026-01-09T10:00:00.000Z',
        ip_address: '192.168.1.10',
        user_agent: 'Chrome/130',
        device_name: 'Chrome Desktop',
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        created_at: '2026-01-01T11:00:00.000Z',
        last_used_at: null,
        expired_at: '2026-01-09T11:00:00.000Z',
        ip_address: '10.0.0.5',
        user_agent: 'Safari/18',
        device_name: 'iPhone Safari',
      },
    ];

    const { requests } = await setupAuthenticatedSession(page, {
      handlers: {
        'profile.detail': () => ({
          body: buildSuccessEnvelope({
            email: 'admin@example.com',
            user_name: 'admin@example.com',
            first_name: 'María',
            middle_name: null,
            last_name: 'Fernández',
            id_marital_status: null,
            birth_date: '1994-03-15',
            nationalities: [],
            id_gender: null,
            phone_number: '77778888',
            id_status: 'st-1',
            document_type: null,
            document: null,
            country: null,
            geographic_division_type: null,
            geographic_division: null,
            street: 'Calle Principal',
            street_number: '10',
            house_number: '5',
            neighborhood: 'Centro',
            block: 'A',
            pathway: '1',
            current: true,
            id_profile: 'prof-1',
            id_people: 'peop-1',
            id_address: 'addr-1',
            profile_img: null,
          }),
        }),
        'auth.getSessions': () => ({
          body: buildSuccessEnvelope(sessions),
        }),
        'auth.revokeSession': req => {
          const revokedId = req.path.split('/').pop();
          sessions = sessions.filter(s => s.id !== revokedId);
          return { body: buildSuccessEnvelope(null) };
        },
        'catalogs.countries.list': () => ({ body: buildPaginatedEnvelope([]) }),
      },
    });

    await page.goto('/profile');

    await expect(page.getByText('Sesiones activas')).toBeVisible();
    await expect(page.getByText('Chrome Desktop')).toBeVisible();
    await expect(page.getByText('iPhone Safari')).toBeVisible();

    const revokeButtons = page.getByRole('button', { name: 'Revocar sesión' });
    await expect(revokeButtons).toHaveCount(2);
    await revokeButtons.nth(1).click();

    await expect
      .poll(() => requests.some(r => r.specId === 'auth.revokeSession'))
      .toBe(true);
    await expect(page.getByText('iPhone Safari')).toBeHidden();
  });

  test('revokes a secondary session, logs out via AppUserMenu, and redirects protected routes to /login', async ({
    page,
  }) => {
    test.skip(
      isRealApiMode(),
      'Deterministic profile revoke + logout redirect mock test',
    );

    let loggedOut = false;
    let sessions = [
      {
        id: '22222222-2222-4222-8222-222222222222',
        created_at: '2026-01-01T10:00:00.000Z',
        last_used_at: '2026-01-02T12:00:00.000Z',
        expired_at: '2026-01-09T10:00:00.000Z',
        ip_address: '192.168.1.10',
        user_agent: 'Chrome/130',
        device_name: 'Chrome Desktop',
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        created_at: '2026-01-01T11:00:00.000Z',
        last_used_at: null,
        expired_at: '2026-01-09T11:00:00.000Z',
        ip_address: '10.0.0.5',
        user_agent: 'Firefox/132',
        device_name: 'Firefox Secondary',
      },
    ];

    const { requests } = await setupAuthenticatedSession(page, {
      handlers: {
        'auth.refreshToken': () =>
          loggedOut
            ? {
                status: 401,
                body: buildValidationErrorEnvelope(
                  'Session revoked',
                  401,
                  'Unauthorized',
                ),
              }
            : { body: buildSuccessEnvelope(buildAuthLoginPayload()) },
        'auth.logout': () => {
          loggedOut = true;
          return { body: buildSuccessEnvelope(null) };
        },
        'profile.detail': () => ({
          body: buildSuccessEnvelope({
            email: 'admin@example.com',
            user_name: 'admin@example.com',
            first_name: 'María',
            middle_name: null,
            last_name: 'Fernández',
            id_marital_status: null,
            birth_date: '1994-03-15',
            nationalities: [],
            id_gender: null,
            phone_number: '77778888',
            id_status: 'st-1',
            document_type: null,
            document: null,
            country: null,
            geographic_division_type: null,
            geographic_division: null,
            street: 'Calle Principal',
            street_number: '10',
            house_number: '5',
            neighborhood: 'Centro',
            block: 'A',
            pathway: '1',
            current: true,
            id_profile: 'prof-1',
            id_people: 'peop-1',
            id_address: 'addr-1',
            profile_img: null,
          }),
        }),
        'auth.getSessions': () => ({
          body: buildSuccessEnvelope(sessions),
        }),
        'auth.revokeSession': req => {
          const revokedId = req.path.split('/').pop();
          sessions = sessions.filter(s => s.id !== revokedId);
          return { body: buildSuccessEnvelope(null) };
        },
        'catalogs.countries.list': () => ({ body: buildPaginatedEnvelope([]) }),
      },
    });

    await page.goto('/profile');
    await expect(page.getByText('Firefox Secondary')).toBeVisible();

    const revokeButtons = page.getByRole('button', { name: 'Revocar sesión' });
    await expect(revokeButtons).toHaveCount(2);
    await revokeButtons.nth(1).click();
    await expect(revokeButtons).toHaveCount(1);

    await page.getByRole('button', { name: 'Menú de usuario' }).click();
    await page.getByText('Cerrar sesión').click();

    await expect(page).toHaveURL(/\/login/);
    expect(requests.some(r => r.specId === 'auth.logout')).toBe(true);

    // Post-logout revisit to protected route redirects to /login
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });
});

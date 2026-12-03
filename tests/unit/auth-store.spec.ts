import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  purgeLegacyAuthStorage,
  useAuthStore,
} from '@/core/store/useAuthStore';

const createJwtWithExp = (expSeconds: number): string => {
  const header = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
  ).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ sub: 'user-1', exp: expSeconds }),
  ).toString('base64url');
  return `${header}.${payload}.sig`;
};

describe('useAuthStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sets session in memory only and validates token expiration with 10s leeway', () => {
    const store = useAuthStore();
    const nowSeconds = Math.floor(Date.now() / 1000);

    // Expiring in 20s -> valid (> 10s leeway)
    store.setSession({
      id: 'u-1',
      user_name: 'tester@example.com',
      access_token: createJwtWithExp(nowSeconds + 20),
      token_type: 'Bearer',
      user: 'Tester',
    });

    expect(store.validSession()).toBe(true);
    expect(localStorage.getItem('access_token')).toBeNull();

    // Expiring in 9s -> considered expired (within 10s leeway)
    store.setSession({
      id: 'u-1',
      user_name: 'tester@example.com',
      access_token: createJwtWithExp(nowSeconds + 9),
      token_type: 'Bearer',
      user: 'Tester',
    });

    expect(store.isTokenExpired()).toBe(true);
    expect(store.validSession()).toBe(false);
  });

  it('handles malformed JWTs as expired', () => {
    const store = useAuthStore();
    store.setSession({
      id: 'u-1',
      user_name: 'tester@example.com',
      access_token: 'not-a-jwt',
      token_type: 'Bearer',
      user: 'Tester',
    });

    expect(store.isTokenExpired()).toBe(true);
    expect(store.validSession()).toBe(false);
  });

  it('purges legacy storage keys on purgeLegacyAuthStorage and closeSession', () => {
    localStorage.setItem('access_token', 'stale');
    localStorage.setItem('refresh_token', 'stale');
    localStorage.setItem('auth_token', 'stale');
    localStorage.setItem('unrelated_key', 'keep-me');

    purgeLegacyAuthStorage();
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('refresh_token')).toBeNull();
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('unrelated_key')).toBe('keep-me');

    const store = useAuthStore();
    const nowSeconds = Math.floor(Date.now() / 1000);
    store.setSession({
      id: 'u-1',
      user_name: 'tester@example.com',
      access_token: createJwtWithExp(nowSeconds + 300),
      token_type: 'Bearer',
      user: 'Tester',
    });
    localStorage.setItem('menu', 'stale');

    store.closeSession();
    expect(store.user).toBeNull();
    expect(store.token).toBeNull();
    expect(store.menu).toEqual([]);
    expect(localStorage.getItem('menu')).toBeNull();
  });
});

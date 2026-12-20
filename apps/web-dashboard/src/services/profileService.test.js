// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import profileService from './profileService';
import { saveSession, readSession, clearSession, AUTH_CHANGE_EVENT } from './authSession';

const user = { id: 7, firstName: 'Test', lastName: 'User' };
const session = { token: 'token-7', expiresAt: '2099-01-01T00:00:00Z', user };
const otherSession = { ...session, token: 'token-8', user: { id: 8 } };
let adapter;
let originalAdapter;

describe('Profile service session safety', () => {
  beforeEach(() => {
    saveSession(session);
    originalAdapter = api.defaults.adapter;
    adapter = vi.fn();
    api.defaults.adapter = adapter;
  });
  afterEach(() => {
    clearSession();
    api.defaults.adapter = originalAdapter;
  });

  it('preserves token and expiration, emitting an auth change on save', async () => {
    const updated = { ...user, firstName: 'Updated' };
    adapter.mockImplementation(async (config) => ({ data: updated, config, status: 200 }));
    const changed = vi.fn();
    window.addEventListener(AUTH_CHANGE_EVENT, changed);
    try {
      const payload = { firstName: 'Updated', lastName: 'User', phoneNumber: null };
      await profileService.updateProfile(payload, session.token);
      expect(adapter.mock.calls[0][0].headers.Authorization).toBe('Bearer token-7');
      expect(readSession()).toEqual({ ...session, user: updated });
      expect(changed).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(AUTH_CHANGE_EVENT, changed);
    }
  });

  it('cancels a request if account switches before the interceptor runs', async () => {
    const pending = profileService.updateProfile({ firstName: 'Updated' }, session.token);
    saveSession(otherSession);
    await expect(pending).rejects.toMatchObject({ code: 'ERR_CANCELED' });
    expect(adapter).not.toHaveBeenCalled();
    expect(readSession()).toEqual(otherSession);
  });

  it('does not overwrite another account after a delayed successful response', async () => {
    let resolve;
    let started;
    const dispatched = new Promise((done) => { started = done; });
    adapter.mockImplementation((config) => new Promise((done) => {
      resolve = () => done({ status: 200, data: { ...user, firstName: 'Updated' }, config });
      started();
    }));
    const pending = profileService.updateProfile({ firstName: 'Updated' }, session.token);
    await dispatched;
    saveSession(otherSession);
    resolve();
    await expect(pending).rejects.toMatchObject({ code: 'ERR_CANCELED' });
    expect(readSession()).toEqual(otherSession);
    await expect(profileService.uploadAvatar(new File(['x'], 'x.png'), session.token)).rejects.toMatchObject({ code: 'ERR_CANCELED' });
    expect(adapter).toHaveBeenCalledTimes(1);
  });

  it('does not log out the new account for a delayed unauthorized response', async () => {
    let reject;
    let started;
    const dispatched = new Promise((done) => { started = done; });
    adapter.mockImplementation((config) => new Promise((_, fail) => {
      reject = () => fail(Object.assign(new Error('Unauthorized'), { config, response: { status: 401 } }));
      started();
    }));
    const pending = profileService.updateProfile({ firstName: 'Updated' }, session.token);
    await dispatched;
    saveSession(otherSession);
    reject();
    await expect(pending).rejects.toMatchObject({ response: { status: 401 } });
    expect(readSession()).toEqual(otherSession);
  });
});

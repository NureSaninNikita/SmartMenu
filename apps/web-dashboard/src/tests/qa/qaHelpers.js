import crypto from 'node:crypto';
import axios from 'axios';
import { expect } from 'vitest';

export const API_URL = import.meta.env.VITE_SMARTMENU_API_URL;
export const ADMIN_EMAIL = import.meta.env.VITE_TEST_ADMIN_EMAIL;
export const ADMIN_PASSWORD = import.meta.env.VITE_TEST_ADMIN_PASSWORD;
export const USER_EMAIL = import.meta.env.VITE_TEST_USER_EMAIL;
export const USER_PASSWORD = import.meta.env.VITE_TEST_USER_PASSWORD;

export function createClient(token = '') {
  return axios.create({
    baseURL: API_URL,
    timeout: 20_000,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

export function authHeaders(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

export async function login(email, password) {
  const { data } = await axios.post(`${API_URL}/auth/login`, { email, password }, { timeout: 20_000 });
  return data;
}

export async function registerAndLogin(prefix = 'qa') {
  const suffix = crypto.randomBytes(6).toString('hex');
  const email = `${prefix}.${Date.now()}.${suffix}@smartmenu-qa.example.com`;
  const password = `QaPass!${suffix}`;
  const firstName = 'QA';
  const lastName = `User${suffix.slice(0, 4)}`;

  const reg = await axios.post(
    `${API_URL}/auth/register`,
    { firstName, lastName, email, password },
    { timeout: 20_000 }
  );
  const auth = await login(email, password);
  return {
    id: reg.data.id,
    email,
    password,
    token: auth.token,
    user: auth.user,
  };
}

export async function expectHttpError(promise, expectedStatuses) {
  const allowed = Array.isArray(expectedStatuses) ? expectedStatuses : [expectedStatuses];
  try {
    await promise;
    expect.unreachable(`Expected HTTP ${allowed.join('/')} but request succeeded`);
  } catch (error) {
    expect(error.response, `Expected HTTP response error, got: ${error.message}`).toBeDefined();
    expect(allowed).toContain(error.response.status);
    return error.response;
  }
}

export async function createEphemeralRestaurant(sysAdminToken, { namePrefix = 'QA Заклад', status = 'Active', city = 'Харків' } = {}) {
  const suffix = crypto.randomBytes(4).toString('hex');
  const { data } = await axios.post(
    `${API_URL}/admin/restaurants`,
    {
      name: `${namePrefix} ${suffix}`,
      description: 'Тимчасовий тестовий заклад QA',
      address: `Тестова вул., ${suffix}`,
      city,
      latitude: 49.9935,
      longitude: 36.2304,
      phoneNumber: `+38050${Math.floor(1000000 + Math.random() * 8999999)}`,
      openingHoursJson: JSON.stringify({ daily: '09:00-22:00' }),
      status,
      moderationReason: status !== 'Pending' ? 'QA auto-setup' : undefined,
    },
    authHeaders(sysAdminToken)
  );
  return data;
}

export async function deactivateEphemeralRestaurant(sysAdminToken, restaurantId) {
  if (!restaurantId || !sysAdminToken) return;
  try {
    await axios.post(
      `${API_URL}/admin/restaurants/${restaurantId}/moderation`,
      { action: 'Deactivate', reason: 'QA cleanup' },
      authHeaders(sysAdminToken)
    );
  } catch {

  }
}

export async function deactivateEphemeralUser(sysAdminToken, userId) {
  if (!userId || !sysAdminToken) return;
  try {
    await axios.patch(
      `${API_URL}/admin/users/${userId}/active`,
      { isActive: false },
      authHeaders(sysAdminToken)
    );
  } catch {

  }
}

import axios from 'axios';
import { describe, expect, it } from 'vitest';
import { API_URL, expectHttpError } from './qaHelpers';

describe('QA-10: Google Auth live API negative checks', () => {
  it('відхиляє порожній або відсутній idToken із 400 Bad Request', async () => {
    await expectHttpError(axios.post(`${API_URL}/auth/google`, {}), 400);
    await expectHttpError(axios.post(`${API_URL}/auth/google`, { idToken: '' }), 400);
    await expectHttpError(axios.post(`${API_URL}/auth/google`, { idToken: '   ' }), 400);
  });

  it('відхиляє недійсний Google idToken (401 якщо Google:ClientIds налаштований, або 503 якщо не налаштований)', async () => {
    const res = await expectHttpError(
      axios.post(`${API_URL}/auth/google`, { idToken: 'not.a.valid.google.jwt.token' }),
      [401, 503]
    );
    expect([401, 503]).toContain(res.status);
    expect(res.data?.token).toBeUndefined();
  });
});

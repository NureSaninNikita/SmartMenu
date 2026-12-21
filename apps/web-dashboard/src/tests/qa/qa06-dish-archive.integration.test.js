import axios from 'axios';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  API_URL,
  authHeaders,
  createEphemeralRestaurant,
  deactivateEphemeralRestaurant,
  deactivateEphemeralUser,
  expectHttpError,
  login,
  registerAndLogin,
} from './qaHelpers';

describe('QA-06: Архівація страви з оцінками й відгуками, права, ідемпотентність, історія та стоп-лист', () => {
  let sysAdminToken = '';
  let restaurantA = null;
  let restaurantB = null;
  let adminA = null;
  let adminB = null;
  let regularUser = null;
  let categoryA = null;
  let dishA = null;
  let createdReviewId = null;

  beforeAll(async () => {
    const sysAuth = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
    sysAdminToken = sysAuth.token;

    restaurantA = await createEphemeralRestaurant(sysAdminToken, { namePrefix: 'QA06 RestA' });
    restaurantB = await createEphemeralRestaurant(sysAdminToken, { namePrefix: 'QA06 RestB' });

    const rawAdminA = await registerAndLogin('qa06-admin-a');
    const rawAdminB = await registerAndLogin('qa06-admin-b');
    regularUser = await registerAndLogin('qa06-user');

    await axios.post(
      `${API_URL}/admin/users/${rawAdminA.id}/restaurants/${restaurantA.id}`,
      {},
      authHeaders(sysAdminToken)
    );
    await axios.post(
      `${API_URL}/admin/users/${rawAdminB.id}/restaurants/${restaurantB.id}`,
      {},
      authHeaders(sysAdminToken)
    );

    const loginAdminA = await login(rawAdminA.email, rawAdminA.password);
    const loginAdminB = await login(rawAdminB.email, rawAdminB.password);
    adminA = { ...rawAdminA, token: loginAdminA.token };
    adminB = { ...rawAdminB, token: loginAdminB.token };

    const catRes = await axios.post(
      `${API_URL}/admin/restaurants/${restaurantA.id}/categories`,
      { name: 'QA06 Основні', description: 'Тестова категорія' },
      authHeaders(adminA.token)
    );
    categoryA = catRes.data;

    const dishRes = await axios.post(
      `${API_URL}/admin/restaurants/${restaurantA.id}/dishes`,
      {
        categoryId: categoryA.id,
        name: 'QA06 Страва для архівації',
        description: 'Смачна страва для перевірки збереження історії',
        price: 250,
        weightGrams: 300,
        ingredientIds: [],
      },
      authHeaders(adminA.token)
    );
    dishA = dishRes.data;

    await axios.put(
      `${API_URL}/dishes/${dishA.id}/rating`,
      { value: 5 },
      authHeaders(regularUser.token)
    );

    const revRes = await axios.post(
      `${API_URL}/dishes/${dishA.id}/reviews`,
      { text: 'Чудова страва перед архівацією (QA-06).' },
      authHeaders(regularUser.token)
    );
    createdReviewId = revRes.data.id;
  }, 60_000);

  afterAll(async () => {
    await deactivateEphemeralUser(sysAdminToken, adminA?.id);
    await deactivateEphemeralUser(sysAdminToken, adminB?.id);
    await deactivateEphemeralUser(sysAdminToken, regularUser?.id);
    await deactivateEphemeralRestaurant(sysAdminToken, restaurantA?.id);
    await deactivateEphemeralRestaurant(sysAdminToken, restaurantB?.id);
  }, 30_000);

  it('відхиляє спробу архівації без прав (гість 401, клієнт 403, інший адмін закладу 403, системний адмін 403)', async () => {
    const url = `${API_URL}/admin/restaurants/${restaurantA.id}/dishes/${dishA.id}/archive`;
    await expectHttpError(axios.patch(url), 401);
    await expectHttpError(axios.patch(url, {}, authHeaders(regularUser.token)), 403);
    await expectHttpError(axios.patch(url, {}, authHeaders(adminB.token)), 403);
    await expectHttpError(axios.patch(url, {}, authHeaders(sysAdminToken)), 403);
  });

  it('архівує страву, ідемпотентно обробляє повторний запит і зберігає оцінки та відгуки в історії', async () => {
    const url = `${API_URL}/admin/restaurants/${restaurantA.id}/dishes/${dishA.id}/archive`;

    const firstArchive = await axios.patch(url, {}, authHeaders(adminA.token));
    expect(firstArchive.status).toBe(200);
    expect(firstArchive.data.status).toBe('Archived');

    const repeatArchive = await axios.patch(url, {}, authHeaders(adminA.token));
    expect(repeatArchive.status).toBe(200);
    expect(repeatArchive.data.status).toBe('Archived');
    expect(repeatArchive.data.updatedAt.replace(/Z$/, '')).toBe(
      firstArchive.data.updatedAt.replace(/Z$/, '')
    );

    const menuRes = await axios.get(`${API_URL}/restaurants/${restaurantA.id}/menu`);
    const menuDishIds = menuRes.data.categories.flatMap((c) => c.dishes.map((d) => d.id));
    expect(menuDishIds).not.toContain(dishA.id);

    const searchRes = await axios.get(`${API_URL}/restaurants/${restaurantA.id}/dishes`);
    expect(searchRes.data.items.map((d) => d.id)).not.toContain(dishA.id);

    const recRes = await axios.get(
      `${API_URL}/restaurants/${restaurantA.id}/recommendations`,
      authHeaders(regularUser.token)
    );
    expect(recRes.data.items.map((d) => d.id)).not.toContain(dishA.id);

    const dishPublic = await axios.get(`${API_URL}/dishes/${dishA.id}`);
    expect(dishPublic.data.status).toBe('Archived');
    expect(dishPublic.data.ratingCount).toBe(1);
    expect(dishPublic.data.averageRating).toBe(5);
    expect(dishPublic.data.reviews.some((r) => r.id === createdReviewId)).toBe(true);

    const publicReviews = await axios.get(`${API_URL}/reviews/public`, {
      params: { dishId: dishA.id },
    });
    expect(publicReviews.data.items.some((r) => r.id === createdReviewId)).toBe(true);

    const historyRes = await axios.get(
      `${API_URL}/reviews/mine/history`,
      authHeaders(regularUser.token)
    );
    const archivedHistoryItem = historyRes.data.items.find((item) => item.id === createdReviewId);
    expect(archivedHistoryItem).toBeDefined();
    expect(archivedHistoryItem.isArchived).toBe(true);
    expect(archivedHistoryItem.rating).toBe(5);

    const now = new Date();
    const from = new Date(now.getTime() - 24 * 3600_000).toISOString();
    const to = new Date(now.getTime() + 24 * 3600_000).toISOString();
    const analytics = await axios.get(
      `${API_URL}/admin/restaurants/${restaurantA.id}/rating-analytics`,
      { params: { from, to }, ...authHeaders(adminA.token) }
    );
    expect(analytics.data.dishes.some((d) => d.id === dishA.id && d.status === 'Archived')).toBe(true);
  });

  it('забороняє повернення архівної страви через стоп-лист, редагування та нові оцінки/відгуки', async () => {
    const availUrl = `${API_URL}/admin/restaurants/${restaurantA.id}/dishes/${dishA.id}/availability`;
    await expectHttpError(axios.patch(availUrl, { isAvailable: true }, authHeaders(adminA.token)), 409);
    await expectHttpError(axios.patch(availUrl, { isAvailable: false }, authHeaders(adminA.token)), 409);

    await expectHttpError(
      axios.put(
        `${API_URL}/admin/restaurants/${restaurantA.id}/dishes/${dishA.id}`,
        {
          categoryId: categoryA.id,
          name: 'Спроба редагування архівної',
          price: 300,
          ingredientIds: [],
        },
        authHeaders(adminA.token)
      ),
      409
    );

    await expectHttpError(
      axios.put(`${API_URL}/dishes/${dishA.id}/rating`, { value: 4 }, authHeaders(regularUser.token)),
      404
    );
    await expectHttpError(
      axios.post(`${API_URL}/dishes/${dishA.id}/reviews`, { text: 'Новий відгук' }, authHeaders(regularUser.token)),
      404
    );
  });
});

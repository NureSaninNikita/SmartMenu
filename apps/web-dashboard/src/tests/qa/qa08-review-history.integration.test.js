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

describe('QA-08: Історія відгуків — порядок, пагінація, порожня історія, архівні страви, видалені та ізоляція', () => {
  let sysAdminToken = '';
  let restaurant = null;
  let restAdmin = null;
  let userA = null;
  let userB = null;
  let dishKeep = null;
  let dishToArchive = null;
  let review1 = null;
  let review2ArchivedDish = null;
  let review3ToDelete = null;
  let review4ToModerateRemove = null;

  beforeAll(async () => {
    const sysAuth = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
    sysAdminToken = sysAuth.token;

    restaurant = await createEphemeralRestaurant(sysAdminToken, { namePrefix: 'QA08 Rest' });
    const rawAdmin = await registerAndLogin('qa08-admin');
    await axios.post(
      `${API_URL}/admin/users/${rawAdmin.id}/restaurants/${restaurant.id}`,
      {},
      authHeaders(sysAdminToken)
    );
    const adminAuth = await login(rawAdmin.email, rawAdmin.password);
    restAdmin = { ...rawAdmin, token: adminAuth.token };

    userA = await registerAndLogin('qa08-user-a');
    userB = await registerAndLogin('qa08-user-b');

    const cat = (
      await axios.post(
        `${API_URL}/admin/restaurants/${restaurant.id}/categories`,
        { name: 'QA08 Категорія' },
        authHeaders(restAdmin.token)
      )
    ).data;

    dishKeep = (
      await axios.post(
        `${API_URL}/admin/restaurants/${restaurant.id}/dishes`,
        { categoryId: cat.id, name: 'QA08 Активна страва', price: 150, ingredientIds: [] },
        authHeaders(restAdmin.token)
      )
    ).data;

    dishToArchive = (
      await axios.post(
        `${API_URL}/admin/restaurants/${restaurant.id}/dishes`,
        { categoryId: cat.id, name: 'QA08 Архівна страва', price: 220, ingredientIds: [] },
        authHeaders(restAdmin.token)
      )
    ).data;
  }, 60_000);

  afterAll(async () => {
    await deactivateEphemeralUser(sysAdminToken, restAdmin?.id);
    await deactivateEphemeralUser(sysAdminToken, userA?.id);
    await deactivateEphemeralUser(sysAdminToken, userB?.id);
    await deactivateEphemeralRestaurant(sysAdminToken, restaurant?.id);
  }, 30_000);

  it('повертає порожню історію для нового користувача', async () => {
    const res = await axios.get(`${API_URL}/reviews/mine/history`, authHeaders(userA.token));
    expect(res.status).toBe(200);
    expect(res.data.items).toEqual([]);
    expect(res.data.total).toBe(0);
  });

  it('перевіряє порядок DESC, пагінацію, архівні страви, виключення видалених та ізоляцію користувачів', async () => {

    review1 = (
      await axios.post(
        `${API_URL}/restaurants/${restaurant.id}/reviews`,
        { text: 'QA08 Відгук 1 (ресторан)' },
        authHeaders(userA.token)
      )
    ).data;

    await axios.put(
      `${API_URL}/dishes/${dishToArchive.id}/rating`,
      { value: 4 },
      authHeaders(userA.token)
    );
    review2ArchivedDish = (
      await axios.post(
        `${API_URL}/dishes/${dishToArchive.id}/reviews`,
        { text: 'QA08 Відгук 2 (архівна страва)' },
        authHeaders(userA.token)
      )
    ).data;

    review3ToDelete = (
      await axios.post(
        `${API_URL}/dishes/${dishKeep.id}/reviews`,
        { text: 'QA08 Відгук 3 (видалить автор)' },
        authHeaders(userA.token)
      )
    ).data;

    review4ToModerateRemove = (
      await axios.post(
        `${API_URL}/dishes/${dishKeep.id}/reviews`,
        { text: 'QA08 Відгук 4 (вилучить модератор)' },
        authHeaders(userA.token)
      )
    ).data;

    await axios.patch(
      `${API_URL}/admin/restaurants/${restaurant.id}/dishes/${dishToArchive.id}/archive`,
      {},
      authHeaders(restAdmin.token)
    );
    await axios.delete(`${API_URL}/reviews/${review3ToDelete.id}`, authHeaders(userA.token));
    await axios.post(
      `${API_URL}/admin/reviews/${review4ToModerateRemove.id}/moderation`,
      { action: 'Remove', reason: 'QA08 moderation removal check' },
      authHeaders(sysAdminToken)
    );

    const full = (
      await axios.get(`${API_URL}/reviews/mine/history`, {
        params: { page: 1, pageSize: 10 },
        ...authHeaders(userA.token),
      })
    ).data;

    expect(full.total).toBe(2);
    expect(full.items.map((x) => x.id)).toEqual([review2ArchivedDish.id, review1.id]);

    const archivedItem = full.items.find((x) => x.id === review2ArchivedDish.id);
    expect(archivedItem.isArchived).toBe(true);
    expect(archivedItem.rating).toBe(4);

    const p1 = (
      await axios.get(`${API_URL}/reviews/mine/history`, {
        params: { page: 1, pageSize: 1 },
        ...authHeaders(userA.token),
      })
    ).data;
    const p2 = (
      await axios.get(`${API_URL}/reviews/mine/history`, {
        params: { page: 2, pageSize: 1 },
        ...authHeaders(userA.token),
      })
    ).data;
    const p3 = (
      await axios.get(`${API_URL}/reviews/mine/history`, {
        params: { page: 3, pageSize: 1 },
        ...authHeaders(userA.token),
      })
    ).data;

    expect(p1.items.map((x) => x.id)).toEqual([review2ArchivedDish.id]);
    expect(p2.items.map((x) => x.id)).toEqual([review1.id]);
    expect(p3.items).toEqual([]);

    await expectHttpError(
      axios.get(`${API_URL}/reviews/mine/history`, {
        params: { page: 0, pageSize: 10 },
        ...authHeaders(userA.token),
      }),
      400
    );

    const userBHistory = (
      await axios.get(`${API_URL}/reviews/mine/history`, authHeaders(userB.token))
    ).data;
    expect(userBHistory.total).toBe(0);
    expect(userBHistory.items).toEqual([]);

    await expectHttpError(
      axios.put(
        `${API_URL}/reviews/${review1.id}`,
        { text: 'Чужа спроба редагування' },
        authHeaders(userB.token)
      ),
      403
    );
    await expectHttpError(
      axios.delete(`${API_URL}/reviews/${review1.id}`, authHeaders(userB.token)),
      403
    );
  });
});

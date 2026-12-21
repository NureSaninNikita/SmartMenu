import crypto from 'node:crypto';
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

describe('QA-11: Негативні перевірки безпеки (3 ролі, чужі дані, старий JWT заблокованого користувача, неавторизовані дії)', () => {
  let sysAdminToken = '';
  let restaurantA = null;
  let restaurantB = null;
  let adminA = null;
  let adminB = null;
  let userA = null;
  let userB = null;
  let userToBlock = null;
  let dishA = null;
  let reviewByUserA = null;
  let impressionEventId = null;

  beforeAll(async () => {
    const sysAuth = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
    sysAdminToken = sysAuth.token;

    restaurantA = await createEphemeralRestaurant(sysAdminToken, { namePrefix: 'QA11 RestA' });
    restaurantB = await createEphemeralRestaurant(sysAdminToken, { namePrefix: 'QA11 RestB' });

    const rawAdminA = await registerAndLogin('qa11-admin-a');
    const rawAdminB = await registerAndLogin('qa11-admin-b');
    userA = await registerAndLogin('qa11-user-a');
    userB = await registerAndLogin('qa11-user-b');
    userToBlock = await registerAndLogin('qa11-block-me');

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

    adminA = { ...rawAdminA, token: (await login(rawAdminA.email, rawAdminA.password)).token };
    adminB = { ...rawAdminB, token: (await login(rawAdminB.email, rawAdminB.password)).token };

    const catA = (
      await axios.post(
        `${API_URL}/admin/restaurants/${restaurantA.id}/categories`,
        { name: 'QA11 Категорія A' },
        authHeaders(adminA.token)
      )
    ).data;

    dishA = (
      await axios.post(
        `${API_URL}/admin/restaurants/${restaurantA.id}/dishes`,
        { categoryId: catA.id, name: 'QA11 Страва A', price: 199, ingredientIds: [] },
        authHeaders(adminA.token)
      )
    ).data;

    reviewByUserA = (
      await axios.post(
        `${API_URL}/dishes/${dishA.id}/reviews`,
        { text: 'QA11 Приватний відгук користувача A' },
        authHeaders(userA.token)
      )
    ).data;

    impressionEventId = crypto.randomUUID();
    await axios.post(
      `${API_URL}/recommendations/events/impressions`,
      { clientEventId: impressionEventId, dishId: dishA.id, kind: 'Base' },
      authHeaders(userA.token)
    );
  }, 60_000);

  afterAll(async () => {
    await deactivateEphemeralUser(sysAdminToken, adminA?.id);
    await deactivateEphemeralUser(sysAdminToken, adminB?.id);
    await deactivateEphemeralUser(sysAdminToken, userA?.id);
    await deactivateEphemeralUser(sysAdminToken, userB?.id);
    await deactivateEphemeralUser(sysAdminToken, userToBlock?.id);
    await deactivateEphemeralRestaurant(sysAdminToken, restaurantA?.id);
    await deactivateEphemeralRestaurant(sysAdminToken, restaurantB?.id);
  }, 30_000);

  it('блокує всі захищені операції для гостя та з битим JWT (401)', async () => {
    const forged = authHeaders('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIiwicm9sZSI6IlN5c3RlbUFkbWluIn0.invalid');

    await expectHttpError(axios.get(`${API_URL}/auth/me`), 401);
    await expectHttpError(axios.get(`${API_URL}/auth/me`, forged), 401);
    await expectHttpError(axios.patch(`${API_URL}/auth/me`, { firstName: 'Hack', lastName: 'User' }), 401);
    await expectHttpError(axios.put(`${API_URL}/dishes/${dishA.id}/rating`, { value: 5 }), 401);
    await expectHttpError(axios.post(`${API_URL}/dishes/${dishA.id}/reviews`, { text: 'Anon' }), 401);
    await expectHttpError(axios.get(`${API_URL}/reviews/mine/history`), 401);
    await expectHttpError(axios.get(`${API_URL}/restaurants/${restaurantA.id}/recommendations`), 401);
    await expectHttpError(axios.get(`${API_URL}/restaurants/recommendations`, { params: { city: 'Харків' } }), 401);
    await expectHttpError(axios.get(`${API_URL}/admin/users`), 401);
    await expectHttpError(axios.get(`${API_URL}/admin/restaurants/${restaurantA.id}/dishes`), 401);
  });

  it('блокує адміністративні ендпоінти для RegisteredUser (403)', async () => {
    const h = authHeaders(userA.token);
    await expectHttpError(axios.get(`${API_URL}/admin/users`, h), 403);
    await expectHttpError(axios.get(`${API_URL}/admin/restaurants`, h), 403);
    await expectHttpError(axios.get(`${API_URL}/admin/reviews`, h), 403);
    await expectHttpError(axios.get(`${API_URL}/admin/restaurants/${restaurantA.id}/categories`, h), 403);
    await expectHttpError(axios.get(`${API_URL}/admin/restaurants/${restaurantA.id}/dishes`, h), 403);
    await expectHttpError(
      axios.patch(`${API_URL}/admin/restaurants/${restaurantA.id}/dishes/${dishA.id}/availability`, { isAvailable: false }, h),
      403
    );
    await expectHttpError(
      axios.patch(`${API_URL}/admin/restaurants/${restaurantA.id}/dishes/${dishA.id}/archive`, {}, h),
      403
    );
  });

  it('ізолює RestaurantAdmin від чужого закладу та від SystemAdmin-ендпоінтів (403)', async () => {
    const hB = authHeaders(adminB.token);
    const from = new Date(Date.now() - 86400_000).toISOString();
    const to = new Date(Date.now() + 86400_000).toISOString();

    await expectHttpError(axios.get(`${API_URL}/admin/restaurants/${restaurantA.id}/categories`, hB), 403);
    await expectHttpError(axios.get(`${API_URL}/admin/restaurants/${restaurantA.id}/dishes`, hB), 403);
    await expectHttpError(
      axios.patch(`${API_URL}/admin/restaurants/${restaurantA.id}/dishes/${dishA.id}/availability`, { isAvailable: false }, hB),
      403
    );
    await expectHttpError(
      axios.patch(`${API_URL}/admin/restaurants/${restaurantA.id}/dishes/${dishA.id}/archive`, {}, hB),
      403
    );
    await expectHttpError(
      axios.get(`${API_URL}/admin/restaurants/${restaurantA.id}/rating-analytics`, { params: { from, to }, ...hB }),
      403
    );
    await expectHttpError(
      axios.get(`${API_URL}/admin/restaurants/${restaurantA.id}/recommendation-analytics`, { params: { from, to }, ...hB }),
      403
    );

    await expectHttpError(axios.get(`${API_URL}/admin/users`, hB), 403);
    await expectHttpError(axios.get(`${API_URL}/admin/restaurants`, hB), 403);
    await expectHttpError(axios.get(`${API_URL}/admin/reviews`, hB), 403);
  });

  it('ізолює SystemAdmin від RestaurantAdmin-ендпоінтів керування меню (403)', async () => {
    const hSys = authHeaders(sysAdminToken);
    await expectHttpError(axios.get(`${API_URL}/admin/restaurants/${restaurantA.id}/dishes`, hSys), 403);
    await expectHttpError(
      axios.patch(`${API_URL}/admin/restaurants/${restaurantA.id}/dishes/${dishA.id}/archive`, {}, hSys),
      403
    );
  });

  it('захищає чужі дані користувача (відгуки та події рекомендацій)', async () => {
    const hB = authHeaders(userB.token);
    await expectHttpError(axios.put(`${API_URL}/reviews/${reviewByUserA.id}`, { text: 'Hack' }, hB), 403);
    await expectHttpError(axios.delete(`${API_URL}/reviews/${reviewByUserA.id}`, hB), 403);
    await expectHttpError(
      axios.post(`${API_URL}/recommendations/events/clicks`, { clientEventId: impressionEventId }, hB),
      404
    );
    await expectHttpError(
      axios.post(
        `${API_URL}/recommendations/events/impressions`,
        { clientEventId: impressionEventId, dishId: dishA.id, kind: 'Base' },
        hB
      ),
      409
    );
  });

  it('негайно інвалідує старий JWT після блокування користувача та після зняття прав RestaurantAdmin (401)', async () => {

    const beforeMe = await axios.get(`${API_URL}/auth/me`, authHeaders(userToBlock.token));
    expect(beforeMe.status).toBe(200);

    await axios.patch(
      `${API_URL}/admin/users/${userToBlock.id}/active`,
      { isActive: false },
      authHeaders(sysAdminToken)
    );

    await expectHttpError(axios.get(`${API_URL}/auth/me`, authHeaders(userToBlock.token)), 401);
    await expectHttpError(axios.get(`${API_URL}/reviews/mine/history`, authHeaders(userToBlock.token)), 401);
    await expectHttpError(login(userToBlock.email, userToBlock.password), 401);

    await axios.delete(
      `${API_URL}/admin/users/${adminB.id}/restaurants/${restaurantB.id}`,
      authHeaders(sysAdminToken)
    );
    await expectHttpError(
      axios.get(`${API_URL}/admin/restaurants/${restaurantB.id}/dishes`, authHeaders(adminB.token)),
      401
    );
    await expectHttpError(axios.get(`${API_URL}/auth/me`, authHeaders(adminB.token)), 401);
  });
});

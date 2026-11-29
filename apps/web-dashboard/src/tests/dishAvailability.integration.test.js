import crypto from 'node:crypto';
import axios from 'axios';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

const API_URL = import.meta.env.VITE_SMARTMENU_API_URL;

function authHeaders(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

async function expectHttpError(promise, expectedStatuses) {
  const allowed = Array.isArray(expectedStatuses)
    ? expectedStatuses
    : [expectedStatuses];

  try {
    await promise;
    expect.unreachable(`Expected request to fail with status ${allowed.join('/')}`);
  } catch (error) {
    expect(error.response).toBeDefined();
    expect(allowed).toContain(error.response.status);
    return error.response;
  }
}

function pickPreservedPublicFields(dish) {
  return {
    id: dish.id,
    restaurantId: dish.restaurantId,
    restaurantName: dish.restaurantName,
    category: dish.category,
    title: dish.title,
    description: dish.description,
    price: dish.price,
    currency: dish.currency,
    weight: dish.weight,
    calories: dish.calories,
    proteins: dish.proteins,
    fats: dish.fats,
    carbohydrates: dish.carbohydrates,
    imageUrl: dish.imageUrl,
    photos: dish.photos,
    ingredients: dish.ingredients,
    averageRating: dish.averageRating,
    ratingCount: dish.ratingCount,
    reviews: dish.reviews,
  };
}

function pickPreservedAdminFields(dish) {
  return {
    id: dish.id,
    restaurantId: dish.restaurantId,
    categoryId: dish.categoryId,
    name: dish.name,
    description: dish.description,
    price: dish.price,
    weightGrams: dish.weightGrams,
    calories: dish.calories,
    proteins: dish.proteins,
    fats: dish.fats,
    carbohydrates: dish.carbohydrates,
    ingredients: dish.ingredients,
    photos: dish.photos,
    createdAt: dish.createdAt,
  };
}

describe('Інтеграційні тести стоп-листа (Dish Availability)', () => {
  let sysAdminToken = '';
  let userToken = '';
  let restaurantAdminToken = '';
  let ephemeralAdminId = null;

  let restaurantAId = null;
  let restaurantBId = null;
  let targetDishId = null;
  let targetDishCategoryId = null;
  let targetDishTitle = '';
  let originalIsAvailable = true;

  let foreignDishBId = null;
  let foreignDishInitialStatus = '';

  let initialPublicSnapshot = null;
  let initialAdminSnapshot = null;

  beforeAll(async () => {
    expect(API_URL, 'VITE_SMARTMENU_API_URL must be configured in .env.local').toBeTruthy();

    const [adminRes, userRes, restaurantsRes] = await Promise.all([
      axios.post(`${API_URL}/auth/login`, {
        email: import.meta.env.VITE_TEST_ADMIN_EMAIL,
        password: import.meta.env.VITE_TEST_ADMIN_PASSWORD,
      }),
      axios.post(`${API_URL}/auth/login`, {
        email: import.meta.env.VITE_TEST_USER_EMAIL,
        password: import.meta.env.VITE_TEST_USER_PASSWORD,
      }),
      axios.get(`${API_URL}/restaurants`),
    ]);

    sysAdminToken = adminRes.data.token;
    userToken = userRes.data.token;

    const activeRestaurants = restaurantsRes.data;
    expect(activeRestaurants.length).toBeGreaterThanOrEqual(2);

    const restaurantDishes = await Promise.all(
      activeRestaurants.slice(0, 8).map(async (restaurant) => {
        const res = await axios.get(`${API_URL}/restaurants/${restaurant.id}/dishes`, {
          params: { page: 1, pageSize: 20 },
        });
        return {
          id: restaurant.id,
          items: res.data.items || [],
        };
      })
    );

    const populated = restaurantDishes.filter((r) => r.items.length > 0);
    expect(populated.length).toBeGreaterThanOrEqual(2);

    let selectedRestaurant = null;
    let selectedDishItem = null;
    let selectedPublicDetail = null;

    for (const candidateRest of populated) {
      const availableItems = candidateRest.items.filter((d) => d.status === 'Available');
      for (const item of availableItems.slice(0, 6)) {
        const detailRes = await axios.get(`${API_URL}/dishes/${item.id}`);
        const detail = detailRes.data;
        if (!selectedDishItem) {
          selectedRestaurant = candidateRest;
          selectedDishItem = item;
          selectedPublicDetail = detail;
        }
        if (detail.ratingCount > 0 && Array.isArray(detail.reviews) && detail.reviews.length > 0) {
          selectedRestaurant = candidateRest;
          selectedDishItem = item;
          selectedPublicDetail = detail;
          break;
        }
      }
      if (
        selectedPublicDetail &&
        selectedPublicDetail.ratingCount > 0 &&
        selectedPublicDetail.reviews.length > 0
      ) {
        break;
      }
    }

    if (!selectedDishItem) {
      selectedRestaurant = populated[0];
      selectedDishItem = selectedRestaurant.items[0];
      const detailRes = await axios.get(`${API_URL}/dishes/${selectedDishItem.id}`);
      selectedPublicDetail = detailRes.data;
    }

    const otherRestaurant = populated.find((r) => r.id !== selectedRestaurant.id);
    expect(otherRestaurant).toBeDefined();

    restaurantAId = selectedRestaurant.id;
    restaurantBId = otherRestaurant.id;
    targetDishId = selectedDishItem.id;
    targetDishCategoryId = selectedDishItem.categoryId;
    targetDishTitle = selectedDishItem.title;
    originalIsAvailable = selectedPublicDetail.status === 'Available';
    initialPublicSnapshot = pickPreservedPublicFields(selectedPublicDetail);

    foreignDishBId = otherRestaurant.items[0].id;
    const foreignDetailRes = await axios.get(`${API_URL}/dishes/${foreignDishBId}`);
    foreignDishInitialStatus = foreignDetailRes.data.status;

    const uniqueEmail = `qa.avail.${Date.now()}.${crypto.randomInt(1000, 9999)}@example.com`;
    const runtimeSecret = `Qa!${crypto.randomBytes(12).toString('hex')}`;

    const regRes = await axios.post(`${API_URL}/auth/register`, {
      firstName: 'QA',
      lastName: 'AvailabilityAdmin',
      email: uniqueEmail,
      password: runtimeSecret,
    });
    ephemeralAdminId = regRes.data.id;

    await axios.post(
      `${API_URL}/admin/users/${ephemeralAdminId}/restaurants/${restaurantAId}`,
      {},
      authHeaders(sysAdminToken)
    );

    const restAdminLogin = await axios.post(`${API_URL}/auth/login`, {
      email: uniqueEmail,
      password: runtimeSecret,
    });
    restaurantAdminToken = restAdminLogin.data.token;

    const adminDetailRes = await axios.get(
      `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}`,
      authHeaders(restaurantAdminToken)
    );
    initialAdminSnapshot = pickPreservedAdminFields(adminDetailRes.data);
  }, 30000);

  afterAll(async () => {
    if (restaurantAdminToken && restaurantAId && targetDishId) {
      await axios
        .patch(
          `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}/availability`,
          { isAvailable: originalIsAvailable },
          authHeaders(restaurantAdminToken)
        )
        .catch(() => { });
    }
    if (sysAdminToken && ephemeralAdminId) {
      if (restaurantAId) {
        await axios
          .delete(
            `${API_URL}/admin/users/${ephemeralAdminId}/restaurants/${restaurantAId}`,
            authHeaders(sysAdminToken)
          )
          .catch(() => { });
      }
      await axios
        .patch(
          `${API_URL}/admin/users/${ephemeralAdminId}/active`,
          { isActive: false },
          authHeaders(sysAdminToken)
        )
        .catch(() => { });
    }
  }, 20000);

  describe('1. Додавання та вилучення зі стоп-листа (перевірка API картки, каталогу та фільтрів)', () => {
    it('переводить страву у стоп-лист (Unavailable) і відображає новий статус в адмін-API, картці та каталозі', async () => {
      const stopRes = await axios.patch(
        `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}/availability`,
        { isAvailable: false },
        authHeaders(restaurantAdminToken)
      );

      expect(stopRes.status).toBe(200);
      expect(stopRes.data.id).toBe(targetDishId);
      expect(stopRes.data.status).toBe('Unavailable');
      expect(stopRes.data.updatedAt).toBeTruthy();

      const idempotentRes = await axios.patch(
        `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}/availability`,
        { isAvailable: false },
        authHeaders(restaurantAdminToken)
      );
      expect(idempotentRes.status).toBe(200);
      expect(idempotentRes.data.status).toBe('Unavailable');

      const [adminDishRes, adminListRes] = await Promise.all([
        axios.get(
          `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}`,
          authHeaders(restaurantAdminToken)
        ),
        axios.get(
          `${API_URL}/admin/restaurants/${restaurantAId}/dishes`,
          authHeaders(restaurantAdminToken)
        ),
      ]);
      expect(adminDishRes.data.status).toBe('Unavailable');
      const dishInAdminList = adminListRes.data.find((d) => d.id === targetDishId);
      expect(dishInAdminList).toBeDefined();
      expect(dishInAdminList.status).toBe('Unavailable');

      const publicDishRes = await axios.get(`${API_URL}/dishes/${targetDishId}`);
      expect(publicDishRes.status).toBe(200);
      expect(publicDishRes.data.status).toBe('Unavailable');

      const [catalogRes, filtersRes] = await Promise.all([
        axios.get(`${API_URL}/restaurants/${restaurantAId}/dishes`, {
          params: {
            query: targetDishTitle,
            categoryId: targetDishCategoryId,
            page: 1,
            pageSize: 100,
          },
        }),
        axios.get(`${API_URL}/restaurants/${restaurantAId}/dish-filters`),
      ]);

      expect(catalogRes.status).toBe(200);
      const dishInCatalog = catalogRes.data.items.find((d) => d.id === targetDishId);
      expect(dishInCatalog).toBeDefined();
      expect(dishInCatalog.status).toBe('Unavailable');


      const onlyAvailable = catalogRes.data.items.filter((d) => d.status === 'Available');
      expect(onlyAvailable.some((d) => d.id === targetDishId)).toBe(false);


      expect(filtersRes.status).toBe(200);
      expect(filtersRes.data.categories.some((c) => c.id === targetDishCategoryId)).toBe(true);
    });

    it('повертає страву зі стоп-листа (Available) і оновлює статус в усіх точках API', async () => {
      const restoreRes = await axios.patch(
        `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}/availability`,
        { isAvailable: true },
        authHeaders(restaurantAdminToken)
      );

      expect(restoreRes.status).toBe(200);
      expect(restoreRes.data.id).toBe(targetDishId);
      expect(restoreRes.data.status).toBe('Available');

      const [publicDishRes, catalogRes, adminDishRes] = await Promise.all([
        axios.get(`${API_URL}/dishes/${targetDishId}`),
        axios.get(`${API_URL}/restaurants/${restaurantAId}/dishes`, {
          params: {
            query: targetDishTitle,
            categoryId: targetDishCategoryId,
            page: 1,
            pageSize: 100,
          },
        }),
        axios.get(
          `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}`,
          authHeaders(restaurantAdminToken)
        ),
      ]);

      expect(publicDishRes.data.status).toBe('Available');
      expect(adminDishRes.data.status).toBe('Available');

      const dishInCatalog = catalogRes.data.items.find((d) => d.id === targetDishId);
      expect(dishInCatalog).toBeDefined();
      expect(dishInCatalog.status).toBe('Available');
    });

    it('відхиляє некоректний запит без isAvailable (400) та неіснуючу страву (404)', async () => {
      await expectHttpError(
        axios.patch(
          `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}/availability`,
          { isAvailable: null },
          authHeaders(restaurantAdminToken)
        ),
        400
      );

      await expectHttpError(
        axios.patch(
          `${API_URL}/admin/restaurants/${restaurantAId}/dishes/9999999/availability`,
          { isAvailable: false },
          authHeaders(restaurantAdminToken)
        ),
        404
      );
    });
  });

  describe('2. Права адміністратора (RBAC / Безпека)', () => {
    it('неавторизований клієнт отримує 401 Unauthorized при спробі змінити доступність', async () => {
      await expectHttpError(
        axios.patch(
          `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}/availability`,
          { isAvailable: false }
        ),
        401
      );
    });

    it('звичайний користувач (RegisteredUser) та SystemAdmin отримують 403 Forbidden', async () => {
      await expectHttpError(
        axios.patch(
          `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}/availability`,
          { isAvailable: false },
          authHeaders(userToken)
        ),
        403
      );

      await expectHttpError(
        axios.patch(
          `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}/availability`,
          { isAvailable: false },
          authHeaders(sysAdminToken)
        ),
        403
      );
    });

    it('адміністратор закладу А не може змінити стоп-лист страви чужого закладу Б (403/404)', async () => {

      await expectHttpError(
        axios.patch(
          `${API_URL}/admin/restaurants/${restaurantBId}/dishes/${foreignDishBId}/availability`,
          { isAvailable: false },
          authHeaders(restaurantAdminToken)
        ),
        403
      );


      await expectHttpError(
        axios.patch(
          `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${foreignDishBId}/availability`,
          { isAvailable: false },
          authHeaders(restaurantAdminToken)
        ),
        404
      );

      const foreignAfterRes = await axios.get(`${API_URL}/dishes/${foreignDishBId}`);
      expect(foreignAfterRes.data.status).toBe(foreignDishInitialStatus);
    });
  });

  describe('3. Збереження даних страви, оцінок і відгуків після циклу стоп-листа', () => {
    it('зберігає всі поля страви, фото, склад, середню оцінку, кількість оцінок та відгуки', async () => {

      const toStopRes = await axios.patch(
        `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}/availability`,
        { isAvailable: false },
        authHeaders(restaurantAdminToken)
      );
      expect(toStopRes.status).toBe(200);
      expect(toStopRes.data.status).toBe('Unavailable');

      const [stoppedPublicRes, stoppedAdminRes] = await Promise.all([
        axios.get(`${API_URL}/dishes/${targetDishId}`),
        axios.get(
          `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}`,
          authHeaders(restaurantAdminToken)
        ),
      ]);

      expect(stoppedPublicRes.data.status).toBe('Unavailable');
      expect(pickPreservedPublicFields(stoppedPublicRes.data)).toEqual(initialPublicSnapshot);
      expect(pickPreservedAdminFields(stoppedAdminRes.data)).toEqual(initialAdminSnapshot);

      const fromStopRes = await axios.patch(
        `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}/availability`,
        { isAvailable: true },
        authHeaders(restaurantAdminToken)
      );
      expect(fromStopRes.status).toBe(200);
      expect(fromStopRes.data.status).toBe('Available');

      const [restoredPublicRes, restoredAdminRes] = await Promise.all([
        axios.get(`${API_URL}/dishes/${targetDishId}`),
        axios.get(
          `${API_URL}/admin/restaurants/${restaurantAId}/dishes/${targetDishId}`,
          authHeaders(restaurantAdminToken)
        ),
      ]);

      expect(restoredPublicRes.data.status).toBe('Available');
      expect(pickPreservedPublicFields(restoredPublicRes.data)).toEqual(initialPublicSnapshot);
      expect(pickPreservedAdminFields(restoredAdminRes.data)).toEqual(initialAdminSnapshot);
    });
  });
});

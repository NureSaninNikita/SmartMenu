import axios from 'axios';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildQrMenuPath } from '../../services/qrMenuService';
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

describe('QA-07: QR активного, порожнього та відключеного закладу, невірний ID, без входу та сталість QR', () => {
  let sysAdminToken = '';
  let activeWithMenu = null;
  let activeEmpty = null;
  let disabledRestaurant = null;
  let restAdmin = null;
  let categoryId = null;
  let dishId = null;

  beforeAll(async () => {
    const sysAuth = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
    sysAdminToken = sysAuth.token;

    activeWithMenu = await createEphemeralRestaurant(sysAdminToken, { namePrefix: 'QA07 Active', status: 'Active' });
    activeEmpty = await createEphemeralRestaurant(sysAdminToken, { namePrefix: 'QA07 Empty', status: 'Active' });
    disabledRestaurant = await createEphemeralRestaurant(sysAdminToken, { namePrefix: 'QA07 Disabled', status: 'Pending' });
    await deactivateEphemeralRestaurant(sysAdminToken, disabledRestaurant.id);

    const rawAdmin = await registerAndLogin('qa07-admin');
    await axios.post(
      `${API_URL}/admin/users/${rawAdmin.id}/restaurants/${activeWithMenu.id}`,
      {},
      authHeaders(sysAdminToken)
    );
    const adminAuth = await login(rawAdmin.email, rawAdmin.password);
    restAdmin = { ...rawAdmin, token: adminAuth.token };

    const catRes = await axios.post(
      `${API_URL}/admin/restaurants/${activeWithMenu.id}/categories`,
      { name: 'QA07 Сніданки' },
      authHeaders(restAdmin.token)
    );
    categoryId = catRes.data.id;

    const dishRes = await axios.post(
      `${API_URL}/admin/restaurants/${activeWithMenu.id}/dishes`,
      { categoryId, name: 'QA07 Сирники', price: 180, ingredientIds: [] },
      authHeaders(restAdmin.token)
    );
    dishId = dishRes.data.id;
  }, 60_000);

  afterAll(async () => {
    await deactivateEphemeralUser(sysAdminToken, restAdmin?.id);
    await deactivateEphemeralRestaurant(sysAdminToken, activeWithMenu?.id);
    await deactivateEphemeralRestaurant(sysAdminToken, activeEmpty?.id);
    await deactivateEphemeralRestaurant(sysAdminToken, disabledRestaurant?.id);
  }, 30_000);

  it('відкриває меню активного закладу без входу (без Authorization)', async () => {
    const res = await axios.get(`${API_URL}/restaurants/${activeWithMenu.id}/menu`);
    expect(res.status).toBe(200);
    expect(res.data.restaurant.id).toBe(activeWithMenu.id);
    expect(res.data.categories).toHaveLength(1);
    expect(res.data.categories[0].dishes.some((d) => d.id === dishId)).toBe(true);
  });

  it('повертає 200 і порожній список категорій для активного порожнього закладу без входу', async () => {
    const res = await axios.get(`${API_URL}/restaurants/${activeEmpty.id}/menu`);
    expect(res.status).toBe(200);
    expect(res.data.restaurant.id).toBe(activeEmpty.id);
    expect(res.data.categories).toEqual([]);
  });

  it('повертає 410 Gone для відключеного закладу', async () => {
    await expectHttpError(axios.get(`${API_URL}/restaurants/${disabledRestaurant.id}/menu`), 410);
    await expectHttpError(axios.get(`${API_URL}/restaurants/${disabledRestaurant.id}`), 410);
  });

  it('повертає 404 для неіснуючого та нечислового ідентифікатора', async () => {
    await expectHttpError(axios.get(`${API_URL}/restaurants/999999999/menu`), 404);
    await expectHttpError(axios.get(`${API_URL}/restaurants/invalid-slug-id/menu`), 404);
  });

  it('зберігає сталість QR-посилання та menuUrl після зміни категорій, ціни та стоп-листа', async () => {
    const beforeRest = (await axios.get(`${API_URL}/restaurants/${activeWithMenu.id}`)).data;
    const beforeQrPath = buildQrMenuPath(activeWithMenu.id);

    await axios.put(
      `${API_URL}/admin/restaurants/${activeWithMenu.id}/dishes/${dishId}`,
      { categoryId, name: 'QA07 Сирники оновлені', price: 210, ingredientIds: [] },
      authHeaders(restAdmin.token)
    );
    await axios.patch(
      `${API_URL}/admin/restaurants/${activeWithMenu.id}/dishes/${dishId}/availability`,
      { isAvailable: false },
      authHeaders(restAdmin.token)
    );
    await axios.post(
      `${API_URL}/admin/restaurants/${activeWithMenu.id}/categories`,
      { name: 'QA07 Напої' },
      authHeaders(restAdmin.token)
    );

    const afterRest = (await axios.get(`${API_URL}/restaurants/${activeWithMenu.id}`)).data;
    const afterQrPath = buildQrMenuPath(activeWithMenu.id);

    expect(afterRest.menuUrl).toBe(beforeRest.menuUrl);
    expect(afterQrPath).toBe(beforeQrPath);

    const menuAfter = (await axios.get(`${API_URL}/restaurants/${activeWithMenu.id}/menu`)).data;
    const updatedDish = menuAfter.categories.flatMap((c) => c.dishes).find((d) => d.id === dishId);
    expect(updatedDish.title).toBe('QA07 Сирники оновлені');
    expect(updatedDish.price).toBe(210);
    expect(updatedDish.status).toBe('Unavailable');
  });
});

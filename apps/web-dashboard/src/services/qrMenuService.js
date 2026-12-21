import api from '../api/axios';
import { imageUrl } from './dishesService';

export function buildQrMenuPath(restaurantId, tableNumber = '') {
  const base = `/qr/${encodeURIComponent(String(restaurantId))}`;
  const trimmedTable = String(tableNumber ?? '').trim();
  if (!trimmedTable) return base;
  return `${base}?${new URLSearchParams({ table: trimmedTable }).toString()}`;
}

export function buildQrMenuUrl(restaurantId, tableNumber = '') {
  const path = buildQrMenuPath(restaurantId, tableNumber);
  if (typeof window === 'undefined') return path;
  return `${window.location.origin}${path}`;
}

export function isValidRestaurantIdParam(rawId) {
  return /^\d+$/.test(String(rawId ?? '').trim()) && Number(rawId) > 0;
}

async function getGuestMenu(restaurantId, { signal } = {}) {
  if (!isValidRestaurantIdParam(restaurantId)) {
    const error = new Error('Недійсний ідентифікатор закладу');
    error.qrState = 'invalid';
    throw error;
  }

  try {
    const { data } = await api.get(
      `/restaurants/${encodeURIComponent(restaurantId)}/menu`,
      { signal }
    );

    const categories = (data.categories || []).map((category) => ({
      ...category,
      dishes: (category.dishes || []).map((dish) => ({
        ...dish,
        imageUrl: imageUrl(dish.imageUrl),
      })),
    }));

    return {
      restaurant: {
        ...data.restaurant,
        logoUrl: imageUrl(data.restaurant?.logoUrl),
      },
      categories,
    };
  } catch (failure) {
    const status = failure?.response?.status;
    if (status === 404) {
      failure.qrState = 'invalid';
    } else if (status === 410) {
      failure.qrState = 'unavailable';
    }
    throw failure;
  }
}

async function getPublicRestaurantStatus(restaurantId, { signal } = {}) {
  try {
    const { data } = await api.get(
      `/restaurants/${encodeURIComponent(restaurantId)}`,
      { signal }
    );
    return {
      status: 'Active',
      restaurant: {
        ...data,
        logoUrl: imageUrl(data.logoUrl),
      },
    };
  } catch (failure) {
    const code = failure?.response?.status;
    if (code === 410) {
      return { status: 'Unavailable', restaurant: null };
    }
    if (code === 404) {
      return { status: 'NotFound', restaurant: null };
    }
    throw failure;
  }
}

const qrMenuService = {
  buildQrMenuPath,
  buildQrMenuUrl,
  isValidRestaurantIdParam,
  getGuestMenu,
  getPublicRestaurantStatus,
};

export default qrMenuService;

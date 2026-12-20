import api from '../api/axios';
import reviewService from './reviewService';

async function loadTargetUrl(review, signal) {
  if (review.isArchived) return null;

  try {
    if (review.dishId != null) {
      const { data } = await api.get(
        `/dishes/${encodeURIComponent(review.dishId)}`, { signal },
      );
      return data.restaurantId == null
        ? null
        : `/restaurants/${data.restaurantId}/dishes/${review.dishId}`;
    }

    if (review.restaurantId != null) {
      await api.get(`/restaurants/${encodeURIComponent(review.restaurantId)}`, { signal });
      return `/restaurants/${review.restaurantId}?tab=reviews`;
    }
  } catch {
    // Keep history readable even when a dish or restaurant is unavailable.
    // The server-provided name and archived flag remain authoritative.
  }

  return null;
}

async function getMyReviewHistory({ page, pageSize, signal }) {
  const result = await reviewService.getMyReviewHistory({ page, pageSize, signal });
  const targets = new Map();

  const items = await Promise.all(result.items.map(async (review) => {
    const key = review.dishId != null
      ? `dish-${review.dishId}`
      : `restaurant-${review.restaurantId}`;

    if (!targets.has(key)) {
      targets.set(key, loadTargetUrl(review, signal));
    }

    return { ...review, targetUrl: await targets.get(key) };
  }));

  return { ...result, items };
}

export default { getMyReviewHistory };

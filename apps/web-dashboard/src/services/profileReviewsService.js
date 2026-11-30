import api from '../api/axios';
import reviewService from './reviewService';
import { imageUrl } from './dishesService';

async function loadTarget(review) {
  if (review.dishId) {
    try {
      const { data: dish } = await api.get(
        `/dishes/${encodeURIComponent(review.dishId)}`,
      );

      return {
        title: dish.title,
        imageUrl: imageUrl(dish.imageUrl),
        restaurantId: dish.restaurantId,
        restaurantName: dish.restaurantName,
        dishId: review.dishId,
        available: true,
      };
    } catch {
      return {
        title: 'Страва недоступна',
        imageUrl: null,
        restaurantId: review.restaurantId,
        restaurantName: '',
        dishId: review.dishId,
        available: false,
      };
    }
  }

  try {
    const { data } = await api.get(
      `/restaurants/${encodeURIComponent(review.restaurantId)}`,
    );

    return {
      title: data.name,
      imageUrl: imageUrl(data.logoUrl),
      restaurantId: data.id,
      restaurantName: data.name,
      available: true,
    };
  } catch {
    return {
      title: 'Заклад недоступний',
      imageUrl: null,
      restaurantId: review.restaurantId,
      restaurantName: '',
      available: false,
    };
  }
}

function getTargetKey(review) {
  return review.dishId
    ? `dish-${review.dishId}`
    : `restaurant-${review.restaurantId}`;
}

async function getMyReviews() {
  const reviews = await reviewService.getMyReviews();
  const targets = new Map();
  const uniqueReviews = [];

  for (const review of reviews) {
    const key = getTargetKey(review);

    if (!targets.has(key)) {
      targets.set(key, null);
      uniqueReviews.push({ key, review });
    }
  }

  let nextIndex = 0;

  async function worker() {
    while (nextIndex < uniqueReviews.length) {
      const { key, review } = uniqueReviews[nextIndex++];
      targets.set(key, await loadTarget(review));
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(4, uniqueReviews.length) },
      () => worker(),
    ),
  );

  return reviews.map((review) => ({
    ...review,
    target: targets.get(getTargetKey(review)),
  }));
}

export default { getMyReviews };
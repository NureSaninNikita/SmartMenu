import api from '../api/axios';

const reviewService = {
  async getPublicReviews({
    dishId,
    restaurantId,
    page = 1,
    pageSize = 5,
    signal,
  }) {
    const { data } = await api.get('/reviews/public', {
      params: { dishId, restaurantId, page, pageSize },
      signal,
    });

    return data;
  },
  async getRestaurantReviews(restaurantId) {
    const { data } = await api.get(
      `/restaurants/${encodeURIComponent(restaurantId)}/reviews`
    );
    return data;
  },
  async getMyReviews() {
    const { data } = await api.get('/reviews/mine');
    return data;
  },
  async getMyReviewHistory({ page, pageSize, signal }) {
    const { data } = await api.get('/reviews/mine/history', {
      params: { page, pageSize },
      signal,
    });
    return data;
  },
  async createDishReview(dishId, text) {
    const { data } = await api.post(
      `/dishes/${encodeURIComponent(dishId)}/reviews`, { text }
    );
    return data;
  },
  async createRestaurantReview(restaurantId, text) {
    const { data } = await api.post(
      `/restaurants/${encodeURIComponent(restaurantId)}/reviews`, { text }
    );
    return data;
  },
  async updateReview(reviewId, text) {
    const { data } = await api.put(
      `/reviews/${encodeURIComponent(reviewId)}`, { text }
    );
    return data;
  },
  async deleteReview(reviewId) {
    await api.delete(`/reviews/${encodeURIComponent(reviewId)}`);
  },
};

export default reviewService;

import api from '../api/axios';

const restaurantAnalyticsService = {
  async getRatings(restaurantId, from, to, signal) {
    const { data } = await api.get(
      `/admin/restaurants/${encodeURIComponent(restaurantId)}/rating-analytics`,
      {
        params: { from, to },
        signal,
      },
    );

    return data;
  },

  async getRecommendations(restaurantId, from, to, signal) {
    const { data } = await api.get(
      `/admin/restaurants/${encodeURIComponent(restaurantId)}/recommendation-analytics`,
      {
        params: { from, to },
        signal,
      },
    );

    return data;
  },
};

export default restaurantAnalyticsService;
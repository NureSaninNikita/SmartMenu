import api from '../api/axios';

const reviewModerationService = {
  async getReviews({ status, page, signal }) {
    const { data } = await api.get('/admin/reviews', {
      params: {
        status: status || undefined,
        page,
        pageSize: 20,
      },
      signal,
    });

    return data;
  },

  async moderate(id, action, reason) {
    const { data } = await api.post(
      `/admin/reviews/${encodeURIComponent(id)}/moderation`,
      {
        action,
        reason: reason.trim() || null,
      },
    );

    return data;
  },
};

export default reviewModerationService;
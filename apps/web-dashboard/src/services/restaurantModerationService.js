import api from '../api/axios';

const moderationPath = (id) =>
  `/admin/restaurants/${encodeURIComponent(id)}/moderation`;

const restaurantModerationService = {
  async decide(id, action, reason) {
    const { data } = await api.post(moderationPath(id), {
      action,
      reason: reason.trim() || null,
    });

    return data;
  },

  async getHistory(id, signal) {
    const { data } = await api.get(moderationPath(id), { signal });
    return data;
  },
};

export default restaurantModerationService;
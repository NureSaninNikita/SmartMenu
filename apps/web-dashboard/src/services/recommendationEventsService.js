import api from '../api/axios';

async function sendEvent(path, payload, token) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await api.post(`/recommendations/events/${path}`, payload, {
        expectedSessionToken: token,
        timeout: 5000,
      });
      return;
    } catch (error) {
      const canRetry =
        error.code !== 'ERR_CANCELED' &&
        (!error.response || error.response.status >= 500);

      if (!canRetry || attempt === 1) throw error;
    }
  }
}

export function createRecommendationTracking({ dishId, kind, token }) {
  const clientEventId = crypto.randomUUID();
  let impressionPromise;
  let clickPromise;

  function impression() {
    if (!impressionPromise) {
      impressionPromise = sendEvent(
        'impressions',
        { clientEventId, dishId, kind },
        token,
      ).catch((error) => {
        impressionPromise = undefined;
        throw error;
      });
    }

    return impressionPromise;
  }

  function click() {
    if (!clickPromise) {
      clickPromise = impression()
        .then(() =>
          sendEvent('clicks', { clientEventId }, token),
        )
        .catch((error) => {
          clickPromise = undefined;
          throw error;
        });
    }

    return clickPromise;
  }

  return { impression, click };
}
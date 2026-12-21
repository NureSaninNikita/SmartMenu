import { useEffect, useState } from 'react';
import restaurantAnalyticsService from '../../services/restaurantAnalyticsService';
import { apiErrorMessage } from '../../services/apiError';

const numberFormatter = new Intl.NumberFormat('uk-UA');

const percentFormatter = new Intl.NumberFormat('uk-UA', {
  maximumFractionDigits: 2,
});

function RecommendationAnalytics({ restaurantId, from, to }) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  const requestKey = `${restaurantId}:${from}:${to}:${attempt}`;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    restaurantAnalyticsService
      .getRecommendations(restaurantId, from, to, controller.signal)
      .then((data) => {
        if (active) {
          setResult({ key: requestKey, data, error: '' });
        }
      })
      .catch((failure) => {
        if (active && !controller.signal.aborted) {
          setResult({
            key: requestKey,
            data: null,
            error: apiErrorMessage(
              failure,
              'Не вдалося завантажити ефективність рекомендацій.',
            ),
          });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [restaurantId, from, to, requestKey]);

  const loading = result?.key !== requestKey;
  const data = loading ? null : result.data;
  const error = loading ? '' : result.error;

  return (
    <section
        className="restaurant-analytics__recommendations"
        aria-labelledby="recommendation-analytics-title"
        >  
        <div className="admin-section__heading">
        <div>
          <h2 id="recommendation-analytics-title">
            Ефективність рекомендацій
          </h2>
          <p>
            Частка показів рекомендованих страв, після яких відкрили
            картку страви.
          </p>
        </div>
      </div>

      {loading ? (
        <p className="admin-message" role="status">
          Завантажуємо ефективність рекомендацій…
        </p>
      ) : error ? (
        <div className="admin-message admin-message--error" role="alert">
          <p>{error}</p>

          <button
            className="admin-button"
            type="button"
            onClick={() => setAttempt((current) => current + 1)}
          >
            Спробувати ще раз
          </button>
        </div>
      ) : data ? (
        <>
          <div className="restaurant-analytics__metrics">
            <div className="restaurant-analytics__metric">
                <div className="restaurant-analytics__metric-text">
                <span>Покази рекомендацій</span>
                <strong>
                    {numberFormatter.format(data.impressionCount)}
                </strong>
                </div>
            </div>

            <div className="restaurant-analytics__metric">
                <div className="restaurant-analytics__metric-text">
                <span>Покази з переходом</span>
                <strong>
                    {numberFormatter.format(data.impressionsWithClick)}
                </strong>
                </div>
            </div>

            <div className="restaurant-analytics__metric">
                <div className="restaurant-analytics__metric-text">
                <span>Частка показів із переходом</span>
                <strong>
                    {data.impressionCount === 0 ||
                    data.clickThroughPercent == null
                    ? 'Немає даних'
                    : `${percentFormatter.format(data.clickThroughPercent)}%`}
                </strong>
                </div>
            </div>
            </div>

          {data.impressionCount === 0 && (
            <p className="admin-message">
              За обраний період показів рекомендацій не зафіксовано.
            </p>
          )}

          <p className="admin-form__hint">
            Період визначається за часом показу рекомендації.
            Повторні переходи в межах одного показу враховуються один раз.
          </p>
        </>
      ) : null}
    </section>
  );
}

export default RecommendationAnalytics;
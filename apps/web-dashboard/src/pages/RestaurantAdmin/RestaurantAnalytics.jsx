import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import restaurantAnalyticsService from '../../services/restaurantAnalyticsService';
import restaurantsService from '../../services/restaurantsService';
import { apiErrorMessage } from '../../services/apiError';
import '../SystemAdmin/SystemAdmin.css';
import './RestaurantAnalytics.css';
import RecommendationAnalytics from './RecommendationAnalytics';

const numberFormatter = new Intl.NumberFormat('uk-UA');

const ratingFormatter = new Intl.NumberFormat('uk-UA', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

function dateValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function periodForDays(days) {
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - (days - 1));
  return {
    from: dateValue(start),
    to: dateValue(today),
  };
}

function requestPeriod(period) {
  const start = new Date(`${period.from}T00:00:00`);
  const end = new Date(`${period.to}T00:00:00`);
  end.setDate(end.getDate() + 1);
  return {
    from: start.toISOString(),
    to: end.toISOString(),
  };
}

function RatingResults({ restaurantId, period }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const range = requestPeriod(period);

    restaurantAnalyticsService
      .getRatings(restaurantId, range.from, range.to, controller.signal)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((failure) => {
        if (active && !controller.signal.aborted) {
          setError(
            apiErrorMessage(
              failure,
              'Не вдалося завантажити статистику. Спробуйте ще раз.',
            ),
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [restaurantId, period]);

  if (isLoading) {
    return (
      <p className="admin-message" role="status">
        Завантажуємо статистику…
      </p>
    );
  }

  if (error) {
    return (
      <div className="admin-message admin-message--error" role="alert">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const dishes = [...(data.dishes || [])].sort(
    (a, b) => (b.ratingCount || 0) - (a.ratingCount || 0),
  );
  const maxRatings = Math.max(1, ...dishes.map((d) => d.ratingCount || 0));

  return (
    <>
      <div className="restaurant-analytics__metrics">
        <div className="restaurant-analytics__metric">
          <div className="restaurant-analytics__metric-text">
            <span>Оцінок за період</span>
            <strong>{numberFormatter.format(data.ratingCount)}</strong>
          </div>
          <span className="restaurant-analytics__metric-icon" aria-hidden="true">💬</span>
        </div>

        <div className="restaurant-analytics__metric">
          <div className="restaurant-analytics__metric-text">
            <span>Середня оцінка</span>
            <strong>
              {data.averageRating == null
                ? '—'
                : ratingFormatter.format(data.averageRating)}
            </strong>
          </div>
          <span className="restaurant-analytics__metric-icon" aria-hidden="true">☆</span>
        </div>

        <div className="restaurant-analytics__metric">
          <div className="restaurant-analytics__metric-text">
            <span>Оцінених страв</span>
            <strong>{numberFormatter.format(dishes.length)}</strong>
          </div>
          <span className="restaurant-analytics__metric-icon" aria-hidden="true">◎</span>
        </div>
      </div>

      <div className="admin-card">
        <div className="restaurant-analytics__card-head">
          <h2>Популярність страв</h2>
          <p>Рейтинг за кількістю оцінок гостей</p>
        </div>

        {dishes.length === 0 ? (
          <div className="admin-card__empty">
            За обраний період оцінок немає. Спробуйте змінити дати.
          </div>
        ) : (
          <div className="admin-card__table-scroll">
            <table className="admin-table admin-table--inside-card restaurant-analytics__table">
              <thead>
                <tr>
                  <th scope="col">Місце</th>
                  <th scope="col">Страва</th>
                  <th scope="col">Кількість оцінок</th>
                  <th scope="col">Середня оцінка</th>
                </tr>
              </thead>

              <tbody>
                {dishes.map((dish, idx) => {
                  const pct = Math.round(((dish.ratingCount || 0) / maxRatings) * 100);
                  return (
                    <tr key={dish.id}>
                      <td>
                        <span className="restaurant-analytics__rank">{idx + 1}</span>
                      </td>

                      <th scope="row">
                        <div className="restaurant-dishes__dish-cell">
                          <span className="restaurant-dishes__thumb" aria-hidden="true">🍽</span>
                          {dish.status === 'Archived' ? (
                            <span className="admin-table__name">
                              {dish.title} <small className="admin-table__secondary">(в архіві)</small>
                            </span>
                          ) : (
                            <Link
                              className="restaurant-analytics__dish-link"
                              to={`/restaurants/${restaurantId}/dishes/${dish.id}`}
                            >
                              {dish.title}
                            </Link>
                          )}
                        </div>
                      </th>

                      <td>
                        <div className="restaurant-analytics__bar-cell">
                          <div className="restaurant-analytics__progress-track" aria-hidden="true">
                            <div
                              className="restaurant-analytics__progress-fill"
                              style={{ width: `${Math.max(6, pct)}%` }}
                            />
                          </div>
                          <strong className="restaurant-analytics__number">
                            {numberFormatter.format(dish.ratingCount)}
                          </strong>
                        </div>
                      </td>

                      <td className="restaurant-analytics__number">
                        {dish.averageRating == null ? (
                          '—'
                        ) : (
                          <>
                            <strong>{ratingFormatter.format(dish.averageRating)}</strong>{' '}
                            <span className="restaurant-analytics__star" aria-hidden="true">★</span>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

function AnalyticsPanel({ restaurantId }) {
  const [preset, setPreset] = useState(30);
  const [draft, setDraft] = useState(() => periodForDays(30));
  const [period, setPeriod] = useState(() => periodForDays(30));
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  function selectPreset(days) {
    const next = periodForDays(days);
    setPreset(days);
    setDraft(next);
    setPeriod(next);
    setError('');
    setRevision((c) => c + 1);
  }

  function applyPeriod(event) {
    event.preventDefault();
    if (!draft.from || !draft.to || draft.from > draft.to) {
      setError('Вкажіть коректний період: початок не може бути пізніше кінця.');
      return;
    }
    setPreset(null);
    setError('');
    setPeriod({ ...draft });
    setRevision((current) => current + 1);
  }

  const range = requestPeriod(period);

  return (
    <>
      <form className="restaurant-analytics__filter-bar" onSubmit={applyPeriod}>
        <div className="restaurant-analytics__presets" role="group" aria-label="Швидкий вибір періоду">
          <span className="restaurant-analytics__cal-icon" aria-hidden="true">📅</span>
          {[
            { days: 1, label: 'Сьогодні' },
            { days: 7, label: '7 днів' },
            { days: 30, label: '30 днів' },
          ].map((item) => (
            <button
              key={item.days}
              type="button"
              className={`restaurant-analytics__preset-btn${preset === item.days ? ' restaurant-analytics__preset-btn--active' : ''}`}
              onClick={() => selectPreset(item.days)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="restaurant-analytics__dates">
          <label className="restaurant-analytics__date-field">
            <span>Від</span>
            <input
              type="date"
              required
              value={draft.from}
              max={draft.to || undefined}
              onChange={(event) => {
                setPreset(null);
                setDraft((current) => ({ ...current, from: event.target.value }));
              }}
            />
          </label>

          <label className="restaurant-analytics__date-field">
            <span>До</span>
            <input
              type="date"
              required
              value={draft.to}
              min={draft.from || undefined}
              onChange={(event) => {
                setPreset(null);
                setDraft((current) => ({ ...current, to: event.target.value }));
              }}
            />
          </label>

          <button className="admin-button admin-button--sm admin-button--primary" type="submit">
            Показати
          </button>
        </div>
      </form>

      {error && (
        <p className="admin-message admin-message--error" role="alert">
          {error}
        </p>
      )}


      <RecommendationAnalytics
        key={`recommendations-${restaurantId}-${period.from}-${period.to}-${revision}`}
        restaurantId={restaurantId}
        from={range.from}
        to={range.to}
      />

      <RatingResults
        key={`${restaurantId}-${period.from}-${period.to}-${revision}`}
        restaurantId={restaurantId}
        period={period}
      />
    </>
  );
}

function RestaurantAnalytics({ session }) {
  const restaurantIds = session?.user?.restaurantIds || [];
  const restaurantIdsKey = JSON.stringify(restaurantIds);
  const [selectedId, setSelectedId] = useState('');
  const [restaurants, setRestaurants] = useState([]);

  const restaurantId =
    restaurantIds.find((id) => String(id) === String(selectedId)) ??
    restaurantIds[0];

  useEffect(() => {
    let active = true;
    const ids = JSON.parse(restaurantIdsKey);

    Promise.allSettled(
      ids.map((id) => restaurantsService.getRestaurantById(id)),
    ).then((results) => {
      if (!active) return;

      setRestaurants(
        results.flatMap((result, index) =>
          result.status === 'fulfilled' && result.value
            ? [{ id: ids[index], name: result.value.name }]
            : [],
        ),
      );
    });

    return () => {
      active = false;
    };
  }, [restaurantIdsKey]);

  function restaurantName(id) {
    return (
      restaurants.find((item) => String(item.id) === String(id))?.name ||
      'Заклад'
    );
  }

  return (
    <main className="admin-page restaurant-analytics">
      <div className="admin-section__heading">
        <div>
          <h1>Аналітика</h1>
          <p>Відстежуйте оцінки гостей і популярність страв за обраний період.</p>
        </div>

        {restaurantIds.length > 1 && (
          <select
            className="restaurant-dishes__select-place"
            aria-label="Обрати заклад"
            value={restaurantId}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {restaurantIds.map((id) => (
              <option key={id} value={id}>
                {restaurantName(id)}
              </option>
            ))}
          </select>
        )}
      </div>

      {restaurantId == null ? (
        <p className="admin-message">
          За вами не закріплено жодного закладу.
        </p>
      ) : (
        <AnalyticsPanel key={restaurantId} restaurantId={restaurantId} />
      )}
    </main>
  );
}

export default RestaurantAnalytics;

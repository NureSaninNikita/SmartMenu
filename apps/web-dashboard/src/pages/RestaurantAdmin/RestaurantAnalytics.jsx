import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import restaurantAnalyticsService from '../../services/restaurantAnalyticsService';
import restaurantsService from '../../services/restaurantsService';
import { apiErrorMessage } from '../../services/apiError';
import '../SystemAdmin/SystemAdmin.css';
import './RestaurantAnalytics.css';

const numberFormatter = new Intl.NumberFormat('uk-UA');

const ratingFormatter = new Intl.NumberFormat('uk-UA', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

const statusLabels = {
  Available: 'Доступна',
  Unavailable: 'Недоступна',
  Archived: 'Архівна',
};

function dateValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function initialPeriod() {
  const today = new Date();
  const start = new Date(today);

  start.setDate(start.getDate() - 29);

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
      .getRatings(
        restaurantId,
        range.from,
        range.to,
        controller.signal,
      )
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

  const dishes = data.dishes || [];

  return (
    <>
      <div className="restaurant-analytics__metrics">
        <div className="restaurant-analytics__metric">
          <span>Оцінок за період</span>
          <strong>{numberFormatter.format(data.ratingCount)}</strong>
        </div>

        <div className="restaurant-analytics__metric">
          <span>Середня оцінка</span>
          <strong>
            {data.averageRating == null
              ? 'Немає оцінок'
              : `${ratingFormatter.format(data.averageRating)} / 5`}
          </strong>
        </div>

        <div className="restaurant-analytics__metric">
          <span>Страв з оцінками</span>
          <strong>{numberFormatter.format(dishes.length)}</strong>
        </div>
      </div>

      <div className="admin-section__heading">
        <div>
          <h2>Оцінки страв</h2>
        </div>
      </div>

      {dishes.length === 0 ? (
        <div className="admin-message">
          За обраний період оцінок немає. Спробуйте змінити дати.
        </div>
      ) : (
        <div className="admin-table-wrapper restaurant-analytics__table-wrapper">
          <table className="admin-table restaurant-analytics__table">

            <thead>
              <tr>
                <th scope="col">Страва</th>
                <th scope="col">Статус</th>
                <th scope="col">Кількість оцінок</th>
                <th scope="col">Середня оцінка</th>
                <th scope="col">Дія</th>
              </tr>
            </thead>

            <tbody>
              {dishes.map((dish) => (
                <tr key={dish.id}>
                  <th scope="row">
                    <span className="admin-table__name">
                      {dish.title}
                    </span>
                  </th>

                  <td>
                    <span
                      className={`admin-status ${
                        dish.status === 'Available'
                          ? 'admin-status--active'
                          : 'admin-status--inactive'
                      }`}
                    >
                      {statusLabels[dish.status] || dish.status}
                    </span>
                  </td>

                  <td className="restaurant-analytics__number">
                    {numberFormatter.format(dish.ratingCount)}
                  </td>

                  <td className="restaurant-analytics__number">
                    {dish.averageRating == null
                      ? 'Немає оцінок'
                      : `${ratingFormatter.format(dish.averageRating)} / 5`}
                  </td>

                  <td>
                    {dish.status === 'Archived' ? (
                      <span className="admin-table__secondary">
                        Страва в архіві
                      </span>
                    ) : (
                      <Link
                        className="admin-button"
                        to={`/restaurants/${restaurantId}/dishes/${dish.id}`}
                      >
                        Відкрити
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function AnalyticsPanel({ restaurantId }) {
  const [draft, setDraft] = useState(initialPeriod);
  const [period, setPeriod] = useState(initialPeriod);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  function applyPeriod(event) {
    event.preventDefault();

    if (!draft.from || !draft.to || draft.from > draft.to) {
      setError('Вкажіть коректний період: початок не може бути пізніше кінця.');
      return;
    }

    setError('');
    setPeriod({ ...draft });
    setRevision((current) => current + 1);
  }

  return (
    <>
      <form
        className="admin-toolbar restaurant-analytics__period"
        onSubmit={applyPeriod}
      >
        <label className="admin-form__field">
          Початок періоду
          <input
            type="date"
            required
            value={draft.from}
            max={draft.to || undefined}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                from: event.target.value,
              }))
            }
          />
        </label>

        <label className="admin-form__field">
          Кінець періоду
          <input
            type="date"
            required
            value={draft.to}
            min={draft.from || undefined}
            onChange={(event) =>
              setDraft((current) => ({
                ...current,
                to: event.target.value,
              }))
            }
          />
        </label>

        <button
          className="admin-button admin-button--primary"
          type="submit"
        >
          Показати статистику
        </button>
      </form>

      {error && (
        <p className="admin-message admin-message--error" role="alert">
          {error}
        </p>
      )}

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
      'Назва закладу недоступна'
    );
  }

  return (
    <main className="admin-page restaurant-analytics">
      <div className="admin-section__heading">
        <div>
          <h1>Статистика закладу</h1>
        </div>
      </div>

      {restaurantId == null ? (
        <p className="admin-message">
          За вами не закріплено жодного закладу.
        </p>
      ) : (
        <>
          <div className="admin-toolbar restaurant-analytics__restaurant">
            {restaurantIds.length > 1 ? (
              <label className="admin-form__field">
                Заклад
                <select
                  value={restaurantId}
                  onChange={(event) => setSelectedId(event.target.value)}
                >
                  {restaurantIds.map((id) => (
                    <option key={id} value={id}>
                      {restaurantName(id)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="admin-form__field">
                <span>Заклад</span>
                <strong>{restaurantName(restaurantId)}</strong>
              </div>
            )}

            <Link
              className="admin-button"
              to={`/restaurants/${restaurantId}`}
            >
              Відкрити меню ↗
            </Link>
          </div>

          <AnalyticsPanel
            key={restaurantId}
            restaurantId={restaurantId}
          />
        </>
      )}
    </main>
  );
}

export default RestaurantAnalytics;
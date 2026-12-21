import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import dishAvailabilityService from '../../services/dishAvailabilityService';
import restaurantsService from '../../services/restaurantsService';
import { apiErrorMessage } from '../../services/apiError';
import '../SystemAdmin/SystemAdmin.css';
import './DishAvailability.css';

function AvailabilityManager({
  restaurantId,
  restaurantIds,
  onRestaurantChange,
}) {
  const [dishes, setDishes] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [attempt, setAttempt] = useState(0);

  const operationRef = useRef(false);
  const restaurantIdsKey = JSON.stringify(restaurantIds);

  useEffect(() => {
    let active = true;

    dishAvailabilityService.getDishes(restaurantId)
      .then((result) => {
        if (active) setDishes(result);
      })
      .catch((failure) => {
        if (active) {
          setLoadError(
            apiErrorMessage(failure, 'Не вдалося завантажити страви.'),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [restaurantId, attempt]);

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

  function getRestaurantName(id) {
    return (
      restaurants.find((restaurant) => String(restaurant.id) === String(id))
        ?.name || 'Назва закладу недоступна'
    );
  }

  async function changeAvailability(dish) {
    if (
      operationRef.current ||
      !['Available', 'Unavailable'].includes(dish.status)
    ) {
      return;
    }

    operationRef.current = true;
    setBusyId(dish.id);
    setError('');
    setMessage('');

    try {
      const updated = await dishAvailabilityService.setAvailability(
        restaurantId,
        dish.id,
        dish.status !== 'Available',
      );

      setDishes((current) =>
        current.map((item) =>
          item.id === dish.id
            ? { ...item, ...updated }
            : item,
        ),
      );

      setMessage(
        updated.status === 'Available'
          ? `«${dish.name}» знову доступна в меню.`
          : `«${dish.name}» додано до стоп-листа.`,
      );
    } catch (failure) {
      setError(
        apiErrorMessage(failure, 'Не вдалося змінити наявність страви.'),
      );
    } finally {
      operationRef.current = false;
      setBusyId(null);
    }
  }

  const menuDishes = dishes.filter((dish) => dish.status !== 'Archived');
  const availableCount = menuDishes.filter(
    (dish) => dish.status === 'Available',
  ).length;
  const unavailableCount = menuDishes.filter(
    (dish) => dish.status === 'Unavailable',
  ).length;

  const normalizedQuery = query.trim().toLocaleLowerCase('uk-UA');

  const filteredDishes = menuDishes.filter((dish) => {
    const matchesQuery = dish.name
      .toLocaleLowerCase('uk-UA')
      .includes(normalizedQuery);

    const matchesStatus = filter === 'all' || dish.status === filter;

    return matchesQuery && matchesStatus;
  });

  return (
    <>
      <div className="admin-toolbar availability-page__restaurant">
        {restaurantIds.length > 1 ? (
          <label className="admin-form__field">
            Заклад
            <select
              value={restaurantId}
              disabled={busyId !== null}
              onChange={(event) => onRestaurantChange(event.target.value)}
            >
              {restaurantIds.map((id) => (
                <option key={id} value={id}>
                  {getRestaurantName(id)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="admin-form__field">
            <span>Заклад</span>
            <strong className="availability-page__restaurant-name">
              {getRestaurantName(restaurantId)}
            </strong>
          </div>
        )}

        <Link
          className="admin-button"
          to={`/restaurants/${restaurantId}`}
        >
          Відкрити меню ↗
        </Link>
      </div>

      {error && (
        <div className="admin-message admin-message--error" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="admin-message admin-message--success" role="status">
          {message}
        </div>
      )}

      {loading ? (
        <p className="admin-message" role="status">
          Завантажуємо страви…
        </p>
      ) : loadError ? (
        <div className="admin-message admin-message--error" role="alert">
          <p>{loadError}</p>
          <button
            className="admin-button"
            type="button"
            onClick={() => {
              setLoadError('');
              setLoading(true);
              setAttempt((current) => current + 1);
            }}
          >
            Спробувати ще раз
          </button>
        </div>
      ) : (
        <>
          <div className="availability-page__summary">
            <span>
              У меню: <strong>{menuDishes.length}</strong>
            </span>
            <span>
              Доступні: <strong>{availableCount}</strong>
            </span>
            <span>
              У стоп-листі: <strong>{unavailableCount}</strong>
            </span>
          </div>

          <div className="admin-toolbar availability-page__filters">
            <label className="admin-form__field">
              Пошук за назвою
              <input
                type="search"
                value={query}
                placeholder="Знайти страву"
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>

            <label className="admin-form__field">
              Наявність
              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              >
                <option value="all">Усі страви</option>
                <option value="Available">Доступні</option>
                <option value="Unavailable">У стоп-листі</option>
              </select>
            </label>
          </div>

          <p className="admin-section__count">
            Показано: {filteredDishes.length} із {menuDishes.length}
          </p>

          {filteredDishes.length === 0 ? (
            <div className="admin-message">
              {menuDishes.length === 0
                ? 'У меню поки немає страв.'
                : 'За обраними умовами страв не знайдено.'}
            </div>
          ) : (
            <div className="admin-table-wrapper">
              <table className="admin-table availability-page__table">
                <thead>
                  <tr>
                    <th scope="col">Страва</th>
                    <th scope="col">Ціна</th>
                    <th scope="col">Статус</th>
                    <th scope="col">Доступна зараз</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredDishes.map((dish) => {
                    const available = dish.status === 'Available';
                    const changing = busyId === dish.id;
                    const canChange = ['Available', 'Unavailable'].includes(
                      dish.status,
                    );

                    return (
                      <tr key={dish.id}>
                        <th scope="row">
                          <Link
                            className="availability-page__dish-link"
                            to={`/restaurants/${restaurantId}/dishes/${dish.id}`}
                          >
                            {dish.name} ↗
                          </Link>
                        </th>

                        <td className="availability-page__price">
                          {new Intl.NumberFormat('uk-UA', {
                            style: 'currency',
                            currency: 'UAH',
                          }).format(dish.price)}
                        </td>

                        <td>
                          <span
                            className={`admin-status ${
                              available
                                ? 'admin-status--active'
                                : 'admin-status--inactive'
                            }`}
                          >
                            {available
                              ? 'Доступна'
                              : dish.status === 'Unavailable'
                                ? 'У стоп-листі'
                                : dish.status}
                          </span>
                        </td>

                        <td>
                          <div className="availability-page__control">
                            <button
                              className="availability-page__switch"
                              type="button"
                              role="switch"
                              aria-checked={available}
                              aria-label={`Доступність страви «${dish.name}»`}
                              disabled={busyId !== null || !canChange}
                              onClick={() => changeAvailability(dish)}
                            >
                              <span />
                            </button>

                            {changing && (
                              <span role="status">Зберігаємо…</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="admin-callout">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" />
              <path d="M12 10.5v6M12 7.5h.01" strokeLinecap="round" />
            </svg>
            <div>
              <strong>Стоп-лист чи архів?</strong> Стоп-лист тимчасово приховує
              страву з активного замовлення. Архівація прибирає її з меню, але
              зберігає історію оцінок та відгуків.
            </div>
          </div>
        </>
      )}
    </>
  );
}

function DishAvailability({ session }) {
  const restaurantIds = session?.user?.restaurantIds || [];
  const [selectedId, setSelectedId] = useState('');

  const restaurantId =
    restaurantIds.find((id) => String(id) === String(selectedId)) ??
    restaurantIds[0];

  return (
    <main className="admin-page availability-page">
      <div className="admin-section__heading">
        <div>
          <h1>Наявність та стоп-лист</h1>
          <p>Керуйте тимчасовою доступністю страв у меню закладу.</p>
        </div>
      </div>

      {restaurantId == null ? (
        <p className="admin-message">
          За вами не закріплено жодного закладу.
        </p>
      ) : (
        <AvailabilityManager
          key={restaurantId}
          restaurantId={restaurantId}
          restaurantIds={restaurantIds}
          onRestaurantChange={setSelectedId}
        />
      )}
    </main>
  );
}

export default DishAvailability;
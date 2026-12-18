import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import RestaurantCard from '../../components/RestaurantCard/RestaurantCard';
import restaurantsService, {
  isRestaurantOpenNow,
} from '../../services/restaurantsService';
import searchService from '../../services/searchService';
import {
  PREFS_CHANGE_EVENT,
  readPreferences,
} from '../../services/preferencesStore';
import { apiErrorMessage } from '../../services/apiError';
import './Restaurants.css';
import useGeolocation from '../../hooks/useGeolocation';
import RestaurantsMap from '../../components/RestaurantsMap/RestaurantsMap';

const CUISINE_LIST = [
  'Середземноморська',
  'Сучасна українська',
  'Європейська',
  'Італійська',
  'Азійська',
  'Кафе та сніданки',
  'Американська',
  'Японська',
];


function Restaurants({ session }) {
  const [searchParams, setSearchParams] = useSearchParams();

  const city = searchParams.get('city')?.trim() || '';
  const cuisine = searchParams.get('cuisine') || '';
  const minRating = searchParams.get('minRating') || '';
  const checkMin = searchParams.get('checkMin') || '0';
  const checkMax = searchParams.get('checkMax') || '1200';
  const search = searchParams.get('query') || '';
  const openOnly = searchParams.get('openNow') === 'true';
  const maxDistanceParam = searchParams.get('maxDistance') || '10';
  const sortBy = searchParams.get('sort') || 'name';

  const [allCities, setAllCities] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [previewMap, setPreviewMap] = useState(new Map());
  const [prefs, setPrefs] = useState(readPreferences);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const {
  coordinates: userCoords,
  isLocating,
  message: geoStatus,
  requestLocation,
  clearLocation,
  } = useGeolocation();
  const [recommended, setRecommended] = useState(null);
  const [recommendedPage, setRecommendedPage] = useState(1);
  const [recommendationLoading, setRecommendationLoading] = useState(false);
  const [recommendationError, setRecommendationError] = useState('');

  useEffect(() => {
    const sync = () => setPrefs(readPreferences());
    window.addEventListener(PREFS_CHANGE_EVENT, sync);
    return () => window.removeEventListener(PREFS_CHANGE_EVENT, sync);
  }, []);

  useEffect(() => {
    let active = true;
    restaurantsService.getRestaurants()
      .then((all) => {
        if (!active) return;
        const cities = [...new Set(all.map((r) => r.city?.trim()).filter(Boolean))]
          .sort((a, b) => a.localeCompare(b, 'uk-UA'));
        setAllCities(cities);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [reloadKey]);

  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();

    async function loadRestaurants() {
      setIsLoading(true);
      setError('');

      try {
        const result = await restaurantsService.searchAllRestaurants({
          city,
          latitude: userCoords?.lat,
          longitude: userCoords?.lon,
          signal: controller.signal,
        });

        if (!isActive) return;

        setRestaurants(result);
        setPreviewMap(new Map());
        setIsLoading(false);

        const missingLogo = result.filter((item) => !item.logoUrl);

        const previews = await Promise.allSettled(
          missingLogo.map(async (item) => {
            const page = await searchService.searchDishes(
              item.id,
              { page: 1, pageSize: 5 },
              { signal: controller.signal },
            );

            const photo =
              page.items.find((dish) => dish.imageUrl)?.imageUrl || null;

            return [item.id, photo];
          }),
        );

        if (!isActive) return;

        const nextMap = new Map();

        for (const outcome of previews) {
          if (outcome.status === 'fulfilled' && outcome.value[1]) {
            nextMap.set(outcome.value[0], outcome.value[1]);
          }
        }

        setPreviewMap(nextMap);
      } catch (failure) {
        if (isActive && !controller.signal.aborted) {
          setError(
            apiErrorMessage(failure, 'Не вдалося завантажити заклади.'),
          );
        }
      } finally {
        if (isActive) setIsLoading(false);
      }
    }

    loadRestaurants();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [city, userCoords, reloadKey]);

  useEffect(() => {
    if (!session || (!city && !userCoords)) return undefined;
    let active = true;

    async function loadRecommendations() {
      setRecommendationLoading(true);
      setRecommendationError('');
      try {
        const result = await restaurantsService.getRecommendations({
          city,
          latitude: userCoords?.lat,
          longitude: userCoords?.lon,
          page: recommendedPage,
        });
        if (active) setRecommended(result);
      } catch (failure) {
        if (active) {
          setRecommendationError(apiErrorMessage(failure, 'Не вдалося завантажити добірку закладів.'));
        }
      } finally {
        if (active) setRecommendationLoading(false);
      }
    }

    loadRecommendations();
    return () => { active = false; };
  }, [city, userCoords, recommendedPage, session]);

  function updateParam(key, value) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
      return next;
    }, { replace: true });
  }

  function resetAllFilters() {
    setSearchParams(new URLSearchParams(), { replace: true });
  }


  const enrichedRestaurants = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('uk-UA');
    const maxDist = Number(maxDistanceParam);
    const blacklistedIds = new Set(prefs.blacklistRestaurants.map((r) => Number(r.id)));

    const list = restaurants
      .filter((restaurant) => !blacklistedIds.has(Number(restaurant.id)))
      .map((restaurant) => ({
          ...restaurant,
          previewImageUrl: previewMap.get(restaurant.id) || null,
        }))
      .filter((restaurant) => {
        if (normalizedSearch) {
          const haystack = [
            restaurant.name,
            restaurant.city,
            restaurant.address,
            restaurant.description,
          ]
            .filter(Boolean)
            .join(' ')
            .toLocaleLowerCase('uk-UA');
          if (!haystack.includes(normalizedSearch)) return false;
        }

        if (openOnly) {
          const openState = isRestaurantOpenNow(restaurant.openingHoursJson);
          if (openState === false) return false;
        }

        if (userCoords && Number.isFinite(maxDist)) {
          if (
            restaurant.distanceKm == null ||
            restaurant.distanceKm > maxDist
          ) {
            return false;
          }
        }

        return true;
      });

    const sorted = [...list];
    if (sortBy === 'distance' && userCoords) {
      sorted.sort((a, b) => {
        if (a.distanceKm == null && b.distanceKm == null) {
          return a.name.localeCompare(b.name, 'uk-UA');
        }
        if (a.distanceKm == null) return 1;
        if (b.distanceKm == null) return -1;
        return a.distanceKm - b.distanceKm;
      });
    } else if (sortBy === 'name_desc') {
      sorted.sort((a, b) => b.name.localeCompare(a.name, 'uk-UA'));
    } else {
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'uk-UA'));
    }

    return sorted;
  }, [restaurants, previewMap, prefs, search, openOnly, maxDistanceParam, userCoords, sortBy]);

  const hasFilters = Boolean(city || search.trim() || openOnly || cuisine || minRating);

  return (
    <main className="restaurants-page">
      <header className="restaurants-page__header">
        <div>
          <span className="sm-eyebrow">Де поїсти</span>
          <h1>Ресторани поруч</h1>
        </div>
        <p className="restaurants-page__intro">
          Перевірені заклади міста з меню, цінами та чесними рейтингами.
        </p>
      </header>

      <section className="restaurants-location-bar" aria-label="Локація">
        <div className="restaurants-location-bar__info">
          <span className="restaurants-location-bar__pin" aria-hidden="true">◎</span>
          <div className="restaurants-location-bar__field">
            <label htmlFor="restaurant-city">Місто</label>
            <select
              id="restaurant-city"
              className="restaurants-location-bar__select"
              value={city}
              onChange={(event) => {
                clearLocation();
                setRecommendedPage(1);
                updateParam('city', event.target.value);
              }}
            >
              <option value="">Усі міста</option>
              {allCities.map((cityName) => (
                <option key={cityName} value={cityName}>
                  {cityName}
                </option>
              ))}
            </select>
            {geoStatus && <p className="restaurants-location-bar__status">{geoStatus}</p>}
          </div>
        </div>

        <button
          type="button"
          className="restaurants-location-bar__btn"
          disabled={isLocating}
          onClick={() => {
            setRecommendedPage(1);
            requestLocation();
            updateParam('sort', 'distance');
          }}
        >
          {isLocating ? 'Визначаємо…' : 'Визначити місцезнаходження'}
        </button>
      </section>

      <section aria-label="Рекомендовані заклади">
        <h2>Рекомендовані заклади</h2>
        {!session ? (
          <p>Увійдіть, щоб отримати добірку закладів.</p>
        ) : !city && !userCoords ? (
          <p>Оберіть місто або визначте місцезнаходження.</p>
        ) : recommendationLoading ? (
          <p role="status">Завантажуємо добірку…</p>
        ) : recommendationError ? (
          <p role="alert">{recommendationError}</p>
        ) : recommended?.items.length > 0 ? (
          <>
            <p>{recommended.kind === 'Personal' ? 'Персональна добірка' : 'Базова добірка'}</p>
            <ul>
              {recommended.items.map((item) => (
                <li key={item.restaurant.id}>
                  <Link to={`/restaurants/${item.restaurant.id}`}>{item.restaurant.name}</Link>
                  {' · '}Релевантність: {item.relevanceScore}
                  {item.distanceKm != null && ` · ${item.distanceKm} км`}
                </li>
              ))}
            </ul>
            {recommended.total > recommended.pageSize && (
              <nav aria-label="Сторінки рекомендацій закладів">
                <button type="button" disabled={recommendedPage === 1} onClick={() => setRecommendedPage(recommendedPage - 1)}>
                  Назад
                </button>
                <span> Сторінка {recommendedPage} </span>
                <button type="button" disabled={recommendedPage * recommended.pageSize >= recommended.total} onClick={() => setRecommendedPage(recommendedPage + 1)}>
                  Далі
                </button>
              </nav>
            )}
          </>
        ) : (
          <p>У цій місцевості поки немає рекомендованих закладів.</p>
        )}
      </section>

      <section className="restaurants-filter-card" aria-label="Фільтри закладів">
        <div className="restaurants-filter-card__search">
          <span aria-hidden="true">⌕</span>
          <input
            id="restaurant-search"
            type="search"
            aria-label="Пошук за назвою або містом"
            placeholder="Пошук за назвою або містом"
            value={search}
            onChange={(event) => updateParam('query', event.target.value)}
          />
        </div>

        <div className="restaurants-filter-card__controls">
          <div className="restaurants-filter-field">
            <label htmlFor="restaurant-cuisine">Кухня</label>
            <select
              id="restaurant-cuisine"
              value={cuisine}
              onChange={(event) => updateParam('cuisine', event.target.value)}
            >
              <option value="">Усі кухні</option>
              {CUISINE_LIST.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="restaurants-filter-field">
            <label htmlFor="restaurant-rating">Мінімальний рейтинг</label>
            <select
              id="restaurant-rating"
              value={minRating}
              onChange={(event) => updateParam('minRating', event.target.value)}
            >
              <option value="">Будь-який</option>
              <option value="4.5">4,5 і вище</option>
              <option value="4">4 і вище</option>
              <option value="3">3 і вище</option>
            </select>
          </div>

          <div className="restaurants-filter-field restaurants-filter-field--check">
            <label>Приблизно на одну особу</label>
            <div className="restaurants-check-inputs">
              <input
                type="number"
                min="0"
                aria-label="Мінімальний чек"
                value={checkMin}
                onChange={(event) => updateParam('checkMin', event.target.value)}
              />
              <span>—</span>
              <input
                type="number"
                min="0"
                aria-label="Максимальний чек"
                value={checkMax}
                onChange={(event) => updateParam('checkMax', event.target.value)}
              />
            </div>
          </div>

          <div className="restaurants-filter-field restaurants-filter-field--range">
            <label htmlFor="restaurant-distance">
              Відстань: до {maxDistanceParam} км
            </label>

            <input
              id="restaurant-distance"
              type="range"
              min="1"
              max="10"
              step="1"
              value={Number(maxDistanceParam) || 10}
              disabled={!userCoords || isLocating}
              onChange={(event) =>
                updateParam('maxDistance', event.target.value)
              }
            />

            {!userCoords && (
              <small>
                Визначте місцезнаходження для пошуку за відстанню.
              </small>
            )}
          </div>

          <label className="restaurants-open-pill">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(event) =>
                updateParam('openNow', event.target.checked ? 'true' : '')
              }
            />
            <span>Відкрито зараз</span>
          </label>
        </div>
      </section>

      <div className="restaurants-results-bar">
        <div className="restaurants-results-bar__left">
          <span role="status">
            {isLoading
              ? 'Завантажуємо заклади…'
              : `Знайдено ${enrichedRestaurants.length} ресторанів`}
          </span>
          {hasFilters && (
            <button
              type="button"
              className="restaurants-filter-reset"
              onClick={resetAllFilters}
            >
              Скинути фільтри ×
            </button>
          )}
        </div>

        <select
          className="restaurants-results-bar__sort"
          aria-label="Сортування закладів"
          value={sortBy}
          onChange={(event) => updateParam('sort', event.target.value === 'name' ? '' : event.target.value)}
        >
          <option value="name">За назвою (А–Я)</option>
          <option value="distance">За відстанню</option>
          <option value="name_desc">За назвою (Я–А)</option>
        </select>
      </div>

      {!isLoading && !error && enrichedRestaurants.length > 0 && (
        <RestaurantsMap
          restaurants={enrichedRestaurants}
          userCoords={userCoords}
        />
      )}
      {isLoading ? (
        <div className="restaurants-page__message" role="status">
          Завантажуємо заклади…
        </div>
      ) : error ? (
        <div className="restaurants-page__message restaurants-page__message--error" role="alert">
          <p>{error}</p>
          <button
            className="restaurants-page__clear"
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            Спробувати ще раз
          </button>
        </div>
      ) : enrichedRestaurants.length > 0 ? (
        <ul className="restaurants-page__grid">
          {enrichedRestaurants.map((restaurant) => (
            <li key={restaurant.id}>
              <RestaurantCard
                restaurant={restaurant}
                distanceKm={restaurant.distanceKm}
              />
            </li>
          ))}
        </ul>
      ) : (
        <div className="restaurants-page__message" role="status">
          <h2 className="sm-serif">
            {hasFilters
              ? 'За заданими фільтрами закладів не знайдено'
              : 'Заклади ще попереду'}
          </h2>
          <p>
            {hasFilters
              ? 'Спробуйте інше місто, змініть запит або скиньте фільтри.'
              : 'Щойно заклади з’являться в системі, ви зможете переглядати їхні меню.'}
          </p>
          {hasFilters && (
            <button
              className="restaurants-page__clear"
              type="button"
              onClick={resetAllFilters}
            >
              Скинути фільтри
            </button>
          )}
        </div>
      )}
    </main>
  );
}

export default Restaurants;

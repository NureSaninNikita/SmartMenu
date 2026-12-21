import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import restaurantsService from '../../services/restaurantsService';
import { imageUrl } from '../../services/dishesService';
import { apiErrorMessage } from '../../services/apiError';
import './RestaurantRecommendations.css';

function PinIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 11v6M12 7v.5" />
    </svg>
  );
}

function EmptySearchIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="10" cy="10" r="7" />
      <path d="M15 15l6 6M7 10h6" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12h17m-7-7 7 7-7 7" />
    </svg>
  );
}

function formatScore(score) {
  if (score == null || !Number.isFinite(Number(score))) return '0';
  return new Intl.NumberFormat('uk-UA', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(Number(score));
}

function formatDistance(distanceKm) {
  if (distanceKm == null || !Number.isFinite(Number(distanceKm))) return '';
  return `${new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 1 }).format(Number(distanceKm))} км`;
}

function RestaurantRecommendations({
  session,
  city,
  userCoords,
  previewMap,
  onOpenAuth,
  onChooseCity,
}) {
  const navigate = useNavigate();
  const sessionToken = session?.token || '';
  const hasLocation = Boolean(city || userCoords);
  const locationKey = `${sessionToken}|${city}|${userCoords?.lat ?? ''}|${userCoords?.lon ?? ''}`;

  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);
  const [whyOpen, setWhyOpen] = useState(false);
  const [state, setState] = useState({
    key: '',
    data: null,
    error: '',
    loading: false,
  });

  useEffect(() => {
    setPage(1);
  }, [locationKey]);

  useEffect(() => {
    if (!sessionToken || !hasLocation) return undefined;

    let active = true;
    const controller = new AbortController();
    const requestKey = `${locationKey}|${page}`;

    setState({
      key: requestKey,
      data: null,
      error: '',
      loading: true,
    });

    restaurantsService
      .getRecommendations({
        city,
        latitude: userCoords?.lat,
        longitude: userCoords?.lon,
        page,
        pageSize: 6,
        signal: controller.signal,
      })
      .then((result) => {
        if (!active) return;
        setState({
          key: requestKey,
          data: result,
          error: '',
          loading: false,
        });
      })
      .catch((failure) => {
        if (!active || failure?.code === 'ERR_CANCELED') return;
        setState({
          key: requestKey,
          data: null,
          error: apiErrorMessage(
            failure,
            'Перевірте з’єднання та спробуйте ще раз.'
          ),
          loading: false,
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [sessionToken, hasLocation, city, userCoords, page, retryKey, locationKey]);

  useEffect(() => {
    if (!whyOpen) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') setWhyOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [whyOpen]);

  const currentRequestKey = `${locationKey}|${page}`;
  const isCurrent = state.key === currentRequestKey;
  const data = isCurrent ? state.data : null;
  const error = isCurrent ? state.error : '';
  const isLoading = Boolean(sessionToken && hasLocation) && (!isCurrent || state.loading);

  const items = data?.items || [];
  const isPersonal = data?.kind === 'Personal';
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  function handleLogin() {
    if (onOpenAuth) onOpenAuth('login');
    else navigate('/login');
  }

  function handleFocusCity() {
    if (onChooseCity) {
      onChooseCity();
      return;
    }
    const select = document.getElementById('restaurant-city');
    if (select) {
      select.scrollIntoView({ behavior: 'smooth', block: 'center' });
      select.focus();
    }
  }

  const explanationLead = isPersonal
    ? 'Враховуємо ваші оцінки страв і вподобання людей зі схожими смаками.'
    : !city && userCoords
      ? 'У радіусі 25 км. За однакової релевантності спочатку показуємо ближчі заклади.'
      : 'Поки оцінок для персоналізації замало, враховуємо середній бал страв і кількість оцінок.';

  return (
    <section
      className="rec-rest"
      aria-labelledby="rec-rest-heading"
      aria-busy={isLoading}
    >
      <div className="rec-rest__heading">
        <h2 id="rec-rest-heading">Рекомендовані заклади</h2>
        {!isLoading && items.length > 0 && (
          <span
            className={`rec-rest__tag${isPersonal ? ' rec-rest__tag--personal' : ''
              }`}
          >
            {isPersonal ? 'Персональна добірка' : 'Базова добірка'}
          </span>
        )}
      </div>

      <div aria-live="polite">
        {!sessionToken ? (
          <div className="rec-rest__empty">
            <span className="rec-rest__empty-icon">
              <PinIcon />
            </span>
            <h3>Увійдіть у SmartMenu</h3>
            <p>Після входу ви побачите рекомендовані заклади.</p>
            <button type="button" className="rec-rest__fill" onClick={handleLogin}>
              Увійти
            </button>
          </div>
        ) : !hasLocation ? (
          <div className="rec-rest__empty">
            <span className="rec-rest__empty-icon">
              <PinIcon />
            </span>
            <h3>Де шукаємо заклади?</h3>
            <p>Оберіть місто або визначте місцезнаходження.</p>
            <button type="button" className="rec-rest__fill" onClick={handleFocusCity}>
              Обрати місто
            </button>
          </div>
        ) : isLoading ? (
          <div className="rec-rest__empty" role="status">
            <span className="rec-rest__empty-icon">
              <PinIcon />
            </span>
            <h3>Оновлюємо добірку…</h3>
            <p>Шукаємо заклади у вибраній місцевості.</p>
          </div>
        ) : error ? (
          <div className="rec-rest__empty rec-rest__empty--error" role="alert">
            <span className="rec-rest__empty-icon rec-rest__empty-icon--error">
              <InfoIcon />
            </span>
            <h3>Не вдалося завантажити добірку</h3>
            <p>{error}</p>
            <button
              type="button"
              className="rec-rest__fill"
              onClick={() => setRetryKey((value) => value + 1)}
            >
              Повторити
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="rec-rest__empty" role="status">
            <span className="rec-rest__empty-icon">
              <EmptySearchIcon />
            </span>
            <h3>
              {city
                ? `У місті ${city} поки немає рекомендацій`
                : 'У вибраній місцевості поки немає рекомендацій'}
            </h3>
            <p>Спробуйте інше місто або знайдіть заклади поруч.</p>
            <button type="button" className="rec-rest__fill" onClick={handleFocusCity}>
              Змінити місто
            </button>
          </div>
        ) : (
          <>
            <p className="rec-rest__lead">{explanationLead}</p>
            <button
              type="button"
              className="rec-rest__why"
              onClick={() => setWhyOpen(true)}
            >
              <InfoIcon />
              <span>Чому такий порядок?</span>
            </button>

            <ul className="rec-rest__cards">
              {items.map((item) => {
                const rest = item.restaurant;
                const photo =
                  imageUrl(rest.logoUrl) ||
                  previewMap?.get(rest.id) ||
                  null;
                const cardIsPersonal = item.kind === 'Personal';
                const distanceText = formatDistance(item.distanceKm);
                const locationBadge = distanceText || rest.city || '';
                const initial = (rest.name || 'S').charAt(0).toLocaleUpperCase('uk-UA');

                return (
                  <li key={rest.id} className="rec-rest__card">
                    <Link
                      to={`/restaurants/${rest.id}`}
                      className="rec-rest__photo"
                      aria-label={`Відкрити заклад ${rest.name}`}
                    >
                      {photo ? (
                        <img src={photo} alt={rest.name} loading="lazy" />
                      ) : (
                        <div className="rec-rest__photo-fallback">
                          <span className="sm-serif">{initial}</span>
                        </div>
                      )}
                      <span
                        className={`rec-rest__card-pill${cardIsPersonal ? ' rec-rest__card-pill--personal' : ''
                          }`}
                      >
                        {cardIsPersonal ? 'Для вас' : 'Популярне'}
                      </span>
                    </Link>

                    <div className="rec-rest__body">
                      <div className="rec-rest__meta">
                        <span className="rec-rest__star">
                          ★ {formatScore(item.relevanceScore)}
                        </span>
                        {locationBadge && (
                          <span className="rec-rest__loc">{locationBadge}</span>
                        )}
                      </div>

                      <h3>
                        <Link to={`/restaurants/${rest.id}`}>{rest.name}</Link>
                      </h3>

                      <p className="rec-rest__sub">
                        {rest.description?.trim() ||
                          [rest.city, rest.address].filter(Boolean).join(', ') ||
                          'Актуальне меню закладу'}
                      </p>

                      <div className="rec-rest__links">
                        <Link
                          to={`/restaurants/${rest.id}`}
                          className="rec-rest__link-main"
                        >
                          <span>Відкрити заклад</span>
                          <ArrowIcon />
                        </Link>
                        <Link
                          to={`/restaurants/${rest.id}?tab=menu`}
                          className="rec-rest__link-menu"
                        >
                          Меню
                        </Link>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {totalPages > 1 && (
              <nav className="rec-rest__pagination" aria-label="Сторінки рекомендацій закладів">
                <button
                  type="button"
                  className="rec-rest__page-btn"
                  disabled={page <= 1}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  Попередня
                </button>
                <span className="rec-rest__page-info">
                  Сторінка {page} із {totalPages}
                </span>
                <button
                  type="button"
                  className="rec-rest__page-btn"
                  disabled={page >= totalPages}
                  onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                >
                  Наступна
                </button>
              </nav>
            )}
          </>
        )}
      </div>

      {whyOpen && (
        <div
          className="rec-rest-modal__backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rec-rest-why-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) setWhyOpen(false);
          }}
        >
          <div className="rec-rest-modal">
            <div className="rec-rest-modal__head">
              <h3 id="rec-rest-why-title">Чому такий порядок?</h3>
              <button
                type="button"
                className="rec-rest-modal__x"
                aria-label="Закрити"
                onClick={() => setWhyOpen(false)}
              >
                ×
              </button>
            </div>
            <p>
              {isPersonal
                ? '«Для вас» враховує схожість смаків. Для закладів без персонального прогнозу використовуємо базовий бал.'
                : 'Коли даних про ваші смаки замало, використовуємо базову добірку. Вона враховує оцінки доступних страв від усіх гостей.'}
            </p>
            <p>
              Що більше оцінок, то більше довіряємо середньому балу. Тому 4,8 за 50 оцінками
              може бути вище за 5,0 за 10 оцінками.
            </p>
            <p>
              За однакового бала ближчий заклад іде першим, якщо відстань відома. Далі
              сортуємо за назвою.
            </p>
            <button
              type="button"
              className="rec-rest__fill rec-rest-modal__confirm"
              onClick={() => setWhyOpen(false)}
            >
              Зрозуміло
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export default RestaurantRecommendations;

import { useEffect, useMemo, useState } from 'react';
import TrackedRecommendationLink from './TrackedRecommendationLink';
import dishesService from '../../services/dishesService';
import { apiErrorMessage } from '../../services/apiError';
import './DishRecommendations.css';

function formatPrice(price, currency = 'UAH') {
  if (price == null || !Number.isFinite(Number(price))) return 'Ціну не вказано';
  if (currency === 'UAH') {
    return `${new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(Number(price))} грн`;
  }
  return new Intl.NumberFormat('uk-UA', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(Number(price));
}

function pluralizeDishes(count) {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return 'страв';
  if (last === 1) return 'страву';
  if (last >= 2 && last <= 4) return 'страви';
  return 'страв';
}

function InfoCircleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 10.5v6M12 7.5h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2.5l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9L12 2.5z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DishPlaceholderIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function DishRecommendations({
  restaurantId,
  session,
  excludeDishId = null,
  refreshKey = 0,
  titleId = 'dish-recommendations-title',
  className = '',
}) {
  const sessionToken = session?.token || '';
  const requestKey = `${restaurantId}:${sessionToken}`;

  const [state, setState] = useState({
    key: '',
    data: null,
    error: '',
    loading: false,
  });
  const [retryCount, setRetryCount] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    if (!sessionToken || !restaurantId) return undefined;
    let active = true;

    setState((current) => ({
      key: requestKey,
      data: current.key === requestKey ? current.data : null,
      error: '',
      loading: true,
    }));

    dishesService
      .getRecommendations(restaurantId)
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
        if (!active) return;
        setState({
          key: requestKey,
          data: null,
          error: apiErrorMessage(
            failure,
            'Не вдалося завантажити рекомендації. Меню нижче залишається доступним.'
          ),
          loading: false,
        });
      });

    return () => {
      active = false;
    };
  }, [restaurantId, sessionToken, requestKey, refreshKey, retryCount]);

  useEffect(() => {
    if (!helpOpen) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') setHelpOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [helpOpen]);

  const isCurrent = state.key === requestKey;
  const data = isCurrent ? state.data : null;
  const error = isCurrent ? state.error : '';
  const isLoading = !isCurrent || state.loading;

  const visibleItems = useMemo(() => {
    const rawItems = data?.items || [];
    if (excludeDishId == null) return rawItems;
    return rawItems.filter((item) => String(item.id) !== String(excludeDishId));
  }, [data, excludeDishId]);

  if (!sessionToken) return null;

  const isPersonal = data?.kind === 'Personal';
  const threshold = Number(data?.personalizationThreshold) > 0
    ? Number(data.personalizationThreshold)
    : 5;
  const userRatingCount = Number.isFinite(Number(data?.userRatingCount))
    ? Number(data.userRatingCount)
    : 0;
  const filledSegments = Math.min(userRatingCount, threshold);
  const remaining = Math.max(0, threshold - userRatingCount);

  return (
    <section
      className={`dish-recs${className ? ` ${className}` : ''}`}
      aria-labelledby={titleId}
      aria-busy={isLoading}
    >
      <div className="dish-recs__head">
        <div>
          <div className="dish-recs__eyebrow-row">
            <span className="dish-recs__eyebrow">Рекомендації</span>
            {data && (
              <span
                className={`dish-recs__badge${
                  isPersonal ? ' dish-recs__badge--personal' : ' dish-recs__badge--base'
                }`}
              >
                {isPersonal && <SparkleIcon />}
                <span>{isPersonal ? 'Персональна добірка' : 'Базова добірка'}</span>
              </span>
            )}
            {isLoading && data && (
              <span className="dish-recs__updating" role="status">
                Оновлюємо добірку…
              </span>
            )}
          </div>
          <h2 id={titleId} className="dish-recs__title">
            {isPersonal ? 'Рекомендації за вашим смаком' : 'Популярні страви закладу'}
          </h2>
        </div>

        {isPersonal && (
          <button
            type="button"
            className="dish-recs__how-btn"
            onClick={() => setHelpOpen(true)}
          >
            Як це працює
          </button>
        )}
      </div>

      {isLoading && !data ? (
        <div className="dish-recs__loading" role="status">
          <div className="dish-recs__skeleton-grid" aria-hidden="true">
            <div className="dish-recs__skeleton-card" />
            <div className="dish-recs__skeleton-card" />
            <div className="dish-recs__skeleton-card" />
          </div>
          <p className="dish-recs__loading-text">Завантажуємо рекомендації…</p>
        </div>
      ) : error ? (
        <div className="dish-recs__error" role="alert">
          <div className="dish-recs__error-text">
            <InfoCircleIcon />
            <span>{error}</span>
          </div>
          <button
            type="button"
            className="dish-recs__retry-btn"
            onClick={() => setRetryCount((value) => value + 1)}
          >
            Спробувати ще раз
          </button>
        </div>
      ) : (
        <>
          {!isPersonal && data && (
            <div className="dish-recs__explain">
              <div className="dish-recs__explain-main">
                <p className="dish-recs__explain-text">
                  <InfoCircleIcon />
                  <span>
                    {remaining > 0
                      ? `Базова добірка · оцініть ще ${remaining} ${pluralizeDishes(remaining)}, щоб активувати персональні рекомендації за вашим смаком`
                      : 'Базова добірка · показуємо найпопулярніші доступні страви закладу, поки формується ваш смаковий профіль'}
                  </span>
                </p>
                <div className="dish-recs__progress" aria-label={`Оцінено ${userRatingCount} із ${threshold}`}>
                  <div className="dish-recs__segments" aria-hidden="true">
                    {Array.from({ length: threshold }, (_, index) => (
                      <span
                        key={index}
                        className={
                          index < filledSegments
                            ? 'dish-recs__segment dish-recs__segment--filled'
                            : 'dish-recs__segment'
                        }
                      />
                    ))}
                  </div>
                  <span className="dish-recs__progress-label">
                    {userRatingCount} з {threshold} оцінок
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="dish-recs__how-btn"
                onClick={() => setHelpOpen(true)}
              >
                Як це працює
              </button>
            </div>
          )}

          {isPersonal && data && (
            <p className="dish-recs__personal-note">
              Враховуємо ваші оцінки страв ({userRatingCount}) та вподобання гостей зі схожими смаками.
            </p>
          )}

          {visibleItems.length === 0 ? (
            <div className="dish-recs__empty" role="status">
              <InfoCircleIcon />
              <span>Наразі немає доступних страв для добірки</span>
            </div>
          ) : (
            <ul className="dish-recs__grid">
              {visibleItems.map((item) => {
                const targetRestaurantId = item.restaurantId ?? restaurantId;
                return (
                    <li key={`${sessionToken}:${data.kind}:${item.id}`}>
                        <TrackedRecommendationLink
                          dishId={item.id}
                          kind={data.kind}
                          token={sessionToken}
                          to={`/restaurants/${targetRestaurantId}/dishes/${item.id}`}
                          className="dish-recs__card"
                        >
                      <div className="dish-recs__thumb">
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt={item.title} loading="lazy" />
                        ) : (
                          <span className="dish-recs__thumb-placeholder">
                            <DishPlaceholderIcon />
                          </span>
                        )}
                      </div>

                      <div className="dish-recs__card-body">
                        <strong className="dish-recs__card-title">{item.title}</strong>
                        <span className="dish-recs__card-meta">
                          <span>{formatPrice(item.price, item.currency)}</span>
                          {item.averageRating != null && Number(item.ratingCount) > 0 && (
                            <span className="dish-recs__card-rating">
                              {' · '}★{' '}
                              {new Intl.NumberFormat('uk-UA', {
                                maximumFractionDigits: 1,
                              }).format(item.averageRating)}
                            </span>
                          )}
                        </span>
                      </div>

                      <span className="dish-recs__card-arrow" aria-hidden="true">
                        →
                      </span>
                      </TrackedRecommendationLink>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {helpOpen && (
        <div
          className="dish-recs-modal__backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${titleId}-help`}
          onClick={(event) => {
            if (event.target === event.currentTarget) setHelpOpen(false);
          }}
        >
          <div className="dish-recs-modal">
            <h3 id={`${titleId}-help`}>Як працюють рекомендації</h3>
            <p>
              Спочатку SmartMenu пропонує популярні доступні страви закладу. Коли ви
              залишаєте достатньо оцінок (від {threshold}), добірка враховує ваші вподобання
              та оцінки гостей зі схожими смаками.
            </p>
            <p className="dish-recs-modal__sub">
              Після кожної нової оцінки страви добірка оновлюється автоматично, а вже
              оцінені страви поступаються місцем новим пропозиціям.
            </p>
            <button
              type="button"
              className="dish-recs-modal__close"
              onClick={() => setHelpOpen(false)}
            >
              Зрозуміло
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export default DishRecommendations;

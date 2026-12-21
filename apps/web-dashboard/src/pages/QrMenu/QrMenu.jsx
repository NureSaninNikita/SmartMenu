import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { SmartMenuMark } from '../../components/Header/Header';
import DishRecommendations from '../../components/DishRecommendations/DishRecommendations';
import qrMenuService from '../../services/qrMenuService';
import { apiErrorMessage } from '../../services/apiError';
import './QrMenu.css';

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

function PinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="9.5" r="2.5" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function TableIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 9h16M6 9v9M18 9v9M9 9v4M15 9v4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function QrErrorIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M14 14h3v3h-3zM19 14h2v2M14 19h2v2M18 19h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function PlateIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2.5l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9L12 2.5z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function QrMenu({ session, onLogout, onOpenAuth }) {
  const { restaurantId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const tableNumber = searchParams.get('table')?.trim() || '';

  const [menuData, setMenuData] = useState(null);
  const [status, setStatus] = useState('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [guestBannerDismissed, setGuestBannerDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    setStatus('loading');
    setErrorMessage('');
    setMenuData(null);
    setSelectedCategoryId(null);

    qrMenuService
      .getGuestMenu(restaurantId, { signal: controller.signal })
      .then((result) => {
        if (!active) return;
        setMenuData(result);
        setStatus('ready');
      })
      .catch((failure) => {
        if (!active || failure?.code === 'ERR_CANCELED') return;
        if (failure?.qrState === 'invalid') {
          setStatus('invalid');
          return;
        }
        if (failure?.qrState === 'unavailable') {
          setStatus('unavailable');
          return;
        }
        setStatus('error');
        setErrorMessage(
          apiErrorMessage(failure, 'Не вдалося завантажити меню закладу. Спробуйте ще раз.')
        );
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [restaurantId, reloadKey]);

  const categories = menuData?.categories || [];

  const allDishes = useMemo(() => {
    const list = [];
    for (const category of categories) {
      for (const dish of category.dishes || []) {
        list.push({
          ...dish,
          categoryId: category.id,
          categoryName: category.name,
        });
      }
    }
    return list;
  }, [categories]);

  const visibleDishes = useMemo(() => {
    if (selectedCategoryId == null) return allDishes;
    return allDishes.filter((dish) => dish.categoryId === selectedCategoryId);
  }, [allDishes, selectedCategoryId]);

  const activeCategoryName = useMemo(() => {
    if (selectedCategoryId == null) return 'Усі страви';
    return categories.find((cat) => cat.id === selectedCategoryId)?.name || 'Усі страви';
  }, [categories, selectedCategoryId]);

  const user = session?.user;
  const initials = user
    ? `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.trim().toLocaleUpperCase('uk-UA') ||
      (user.email?.[0] || 'U').toLocaleUpperCase('uk-UA')
    : '';

  function handleLoginClick() {
    if (onOpenAuth) {
      onOpenAuth('login');
    } else {
      navigate('/login');
    }
  }

  function handleLogoutClick() {
    if (onLogout) onLogout();
  }

  const restaurant = menuData?.restaurant || null;
  const isEmptyMenu = status === 'ready' && allDishes.length === 0;

  return (
    <div className="qr-shell">
      <header className="qr-header">
        <div className="qr-header__inner">
          <Link to="/" className="qr-header__brand" aria-label="SmartMenu — на головну">
            <SmartMenuMark />
            <span className="qr-header__wordmark">
              Smart<span>Menu</span>
            </span>
          </Link>

          <div className="qr-header__actions">
            {user ? (
              <>
                <Link to="/profile" className="qr-header__profile-btn">
                  <span className="qr-header__initials" aria-hidden="true">
                    {initials}
                  </span>
                  <span>Мій профіль</span>
                </Link>
                <button
                  type="button"
                  className="qr-header__logout-btn"
                  onClick={handleLogoutClick}
                >
                  Вийти
                </button>
              </>
            ) : (
              <button
                type="button"
                className="qr-header__login-btn"
                onClick={handleLoginClick}
              >
                Увійти
              </button>
            )}
          </div>
        </div>
      </header>

      {(restaurant || status === 'unavailable') && (
        <div className="qr-subbar">
          <div className="qr-subbar__inner">
            <div className="qr-subbar__place">
              <span className="qr-subbar__pin">
                <PinIcon />
              </span>
              <strong>
                {restaurant
                  ? `${restaurant.name}${restaurant.city ? ` · ${restaurant.city}` : ''}`
                  : `Заклад №${restaurantId}`}
              </strong>
              {tableNumber && (
                <span className="qr-subbar__table">
                  <TableIcon />
                  <span>Стіл №{tableNumber}</span>
                </span>
              )}
            </div>

            <Link to="/restaurants" className="qr-subbar__switch">
              Змінити заклад →
            </Link>
          </div>
        </div>
      )}

      {status === 'ready' && !isEmptyMenu && categories.length > 0 && (
        <div className="qr-categories">
          <div className="qr-categories__inner" role="tablist" aria-label="Категорії меню">
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategoryId === null}
              className={
                selectedCategoryId === null
                  ? 'qr-cat-pill qr-cat-pill--active'
                  : 'qr-cat-pill'
              }
              onClick={() => setSelectedCategoryId(null)}
            >
              Усі страви
            </button>
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={selectedCategoryId === category.id}
                className={
                  selectedCategoryId === category.id
                    ? 'qr-cat-pill qr-cat-pill--active'
                    : 'qr-cat-pill'
                }
                onClick={() => setSelectedCategoryId(category.id)}
              >
                {category.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <main className="qr-main">
        {status === 'loading' && (
          <div className="qr-state-card" role="status">
            <div className="qr-state-card__icon">
              <PlateIcon />
            </div>
            <h1>Завантажуємо меню…</h1>
            <p>Отримуємо актуальні страви закладу.</p>
          </div>
        )}

        {status === 'invalid' && (
          <div className="qr-state-card" role="alert">
            <div className="qr-state-card__icon qr-state-card__icon--danger">
              <QrErrorIcon />
            </div>
            <h1>Недійсний або застарілий QR-код</h1>
            <p>Перевірте посилання або знайдіть заклад вручну.</p>
            <Link to="/restaurants" className="qr-state-card__btn">
              Пошук закладів →
            </Link>
          </div>
        )}

        {status === 'unavailable' && (
          <div className="qr-state-card" role="alert">
            <div className="qr-state-card__icon">
              <PinIcon />
            </div>
            <h1>Заклад тимчасово недоступний</h1>
            <p>Меню цього ресторану наразі приховано.</p>
            <Link to="/restaurants" className="qr-state-card__btn">
              Знайти заклади поруч →
            </Link>
          </div>
        )}

        {status === 'error' && (
          <div className="qr-state-card" role="alert">
            <div className="qr-state-card__icon qr-state-card__icon--danger">
              <QrErrorIcon />
            </div>
            <h1>Не вдалося відкрити меню</h1>
            <p>{errorMessage}</p>
            <div className="qr-state-card__actions">
              <button
                type="button"
                className="qr-state-card__btn"
                onClick={() => setReloadKey((value) => value + 1)}
              >
                Спробувати ще раз
              </button>
              <Link to="/restaurants" className="qr-state-card__secondary">
                Пошук закладів
              </Link>
            </div>
          </div>
        )}

        {isEmptyMenu && (
          <div className="qr-state-card" role="status">
            <div className="qr-state-card__icon">
              <PlateIcon />
            </div>
            <h1>У меню ще немає доданих страв</h1>
            <p>
              Адміністратор закладу ще наповнює меню. Спробуйте повернутися пізніше або
              оберіть інший заклад.
            </p>
            <Link to="/restaurants" className="qr-state-card__btn">
              Переглянути інші заклади →
            </Link>
          </div>
        )}

        {status === 'ready' && !isEmptyMenu && restaurant && (
          <div className="qr-content">
            <div className="qr-heading">
              <span className="qr-heading__icon" aria-hidden="true">
                <PlateIcon />
              </span>
              <div>
                <h1>Меню закладу</h1>
                <p>
                  {restaurant.description?.trim() ||
                    [restaurant.city, restaurant.address].filter(Boolean).join(', ') ||
                    restaurant.name}
                </p>
              </div>
            </div>

            {!session && !guestBannerDismissed && (
              <div className="qr-guest-banner">
                <div className="qr-guest-banner__text">
                  <SparkleIcon />
                  <span>
                    Увійдіть, щоб бачити персональні рекомендації страв у цьому закладі
                  </span>
                </div>
                <div className="qr-guest-banner__actions">
                  <button
                    type="button"
                    className="qr-guest-banner__btn"
                    onClick={handleLoginClick}
                  >
                    Увійти
                  </button>
                  <button
                    type="button"
                    className="qr-guest-banner__close"
                    aria-label="Приховати підказку"
                    onClick={() => setGuestBannerDismissed(true)}
                  >
                    ×
                  </button>
                </div>
              </div>
            )}

            {session && (
              <DishRecommendations
                restaurantId={restaurant.id}
                session={session}
                titleId="qr-recommendations-title"
                className="qr-recommendations"
              />
            )}

            <div className="qr-section-bar">
              <h2>{activeCategoryName}</h2>
              <span>Страв: {visibleDishes.length}</span>
            </div>

            {visibleDishes.length === 0 ? (
              <div className="qr-category-empty" role="status">
                <p>У цій категорії наразі немає страв.</p>
                <button
                  type="button"
                  className="qr-state-card__secondary"
                  onClick={() => setSelectedCategoryId(null)}
                >
                  Показати всі страви
                </button>
              </div>
            ) : (
              <ul className="qr-dishes-grid">
                {visibleDishes.map((dish) => {
                  const unavailable = dish.status === 'Unavailable';
                  return (
                    <li key={dish.id}>
                      <Link
                        to={`/restaurants/${restaurant.id}/dishes/${dish.id}`}
                        className={`qr-dish-card${unavailable ? ' qr-dish-card--unavailable' : ''}`}
                      >
                        <div className="qr-dish-card__media">
                          {dish.imageUrl ? (
                            <img src={dish.imageUrl} alt={dish.title} loading="lazy" />
                          ) : (
                            <div className="qr-dish-card__placeholder">
                              <PlateIcon />
                              <span>Фото відсутнє</span>
                            </div>
                          )}

                          {unavailable && (
                            <span className="qr-dish-card__badge">Недоступно</span>
                          )}
                        </div>

                        <div className="qr-dish-card__body">
                          <h3 className="qr-dish-card__title">{dish.title}</h3>
                          {dish.description?.trim() && (
                            <p className="qr-dish-card__desc">{dish.description}</p>
                          )}
                          <div className="qr-dish-card__foot">
                            <span className="qr-dish-card__category">
                              {dish.categoryName}
                            </span>
                            <strong className="qr-dish-card__price">
                              {formatPrice(dish.price, dish.currency)}
                            </strong>
                          </div>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </main>

      <footer className="qr-footer">
        <div className="qr-footer__inner">
          <strong>SmartMenu</strong>
          <span>{session ? 'Персональний режим · QR-меню' : 'Гостьовий режим · QR-меню'}</span>
        </div>
      </footer>
    </div>
  );
}

export default QrMenu;

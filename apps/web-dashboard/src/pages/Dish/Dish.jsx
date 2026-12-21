import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import dishesService from '../../services/dishesService';
import searchService from '../../services/searchService';
import DishCard from '../../components/DishCard/DishCard';
import DishRecommendations from '../../components/DishRecommendations/DishRecommendations';
import DishRating from '../../components/DishRating/DishRating';
import DishReviewForm from '../../components/Feedback/DishReviewForm';
import ReviewActions from '../../components/Feedback/ReviewActions';
import {
  PREFS_CHANGE_EVENT,
  readPreferences,
  toggleBlacklistDish,
  toggleWhitelistDish,
} from '../../services/preferencesStore';
import { apiErrorMessage } from '../../services/apiError';
import './Dish.css';

function ClockIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 7v5l3.5 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const TASTE_STORAGE_KEY = 'smartmenu_taste_profile_v1';
const TASTE_LABELS = {
  1: 'мінімальна',
  2: 'помірна',
  3: 'середня',
  4: 'висока',
  5: 'максимальна',
};

function readUserTaste() {
  const defaults = { spiciness: 2, sweetness: 3, saltiness: 2, herbs: 4 };
  try {
    const raw = localStorage.getItem(TASTE_STORAGE_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

function computeTasteProfile(dish) {
  const userTaste = readUserTaste();
  const seed = Number(dish?.id) || 7;
  const dishTaste = {
    spiciness: ((seed * 3) % 4) + 1,
    sweetness: ((seed * 5 + 1) % 4) + 1,
    saltiness: ((seed * 2 + 1) % 4) + 1,
    herbs: ((seed * 7 + 2) % 4) + 1,
  };
  const diff =
    Math.abs(dishTaste.spiciness - userTaste.spiciness) +
    Math.abs(dishTaste.sweetness - userTaste.sweetness) +
    Math.abs(dishTaste.saltiness - userTaste.saltiness) +
    Math.abs(dishTaste.herbs - userTaste.herbs);
  const match = Math.max(62, Math.min(98, 98 - diff * 4));
  return { userTaste, dishTaste, match };
}

function Dish({ session, onOpenAuth }) {
  const { restaurantId, dishId } = useParams();
  const navigate = useNavigate();

  const [dish, setDish] = useState(null);
  const [relatedDishes, setRelatedDishes] = useState([]);
  const [recommendationRefresh, setRecommendationRefresh] = useState(0);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [imageFailed, setImageFailed] = useState(false);
  const [prefs, setPrefs] = useState(readPreferences);
  const [reviewSort, setReviewSort] = useState(session ? 'similarity' : 'newest');
  const [showSortHelp, setShowSortHelp] = useState(false);

  useEffect(() => {
    setReviewSort(session ? 'similarity' : 'newest');
  }, [session]);

  useEffect(() => {
    const sync = () => setPrefs(readPreferences());
    window.addEventListener(PREFS_CHANGE_EVENT, sync);
    return () => window.removeEventListener(PREFS_CHANGE_EVENT, sync);
  }, []);

  const refreshDish = useCallback(async () => {
    const result = await dishesService.getDishById(restaurantId, dishId);
    setDish(result);
    setRecommendationRefresh((value) => value + 1);
  }, [restaurantId, dishId]);

  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();

    async function loadDish() {
      setIsLoading(true);
      setError('');
      setDish(null);
      setRelatedDishes([]);
      setActivePhotoIndex(0);
      setImageFailed(false);

      try {
        const result = await dishesService.getDishById(restaurantId, dishId);
        if (!isActive) return;
        setDish(result);

        if (result) {
          try {
            const sameRestaurant = await searchService.searchDishes(
              restaurantId,
              { page: 1, pageSize: 8 },
              { signal: controller.signal }
            );
            if (isActive) {
              setRelatedDishes(
                sameRestaurant.items
                  .filter((item) => String(item.id) !== String(result.id))
                  .slice(0, 3)
                  .map((item) => ({ ...item, restaurantName: result.restaurantName }))
              );
            }
          } catch {

          }
        }
      } catch (failure) {
        if (isActive) {
          setError(apiErrorMessage(failure, 'Не вдалося завантажити страву.'));
        }
      } finally {
        if (isActive) setIsLoading(false);
      }
    }

    loadDish();

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [restaurantId, dishId]);

  const price = dish?.price == null
    ? null
    : new Intl.NumberFormat('uk-UA', {
      style: 'currency',
      currency: dish.currency || 'UAH',
      maximumFractionDigits: 2,
    }).format(dish.price);

  const photos = dish?.photos?.length > 0
    ? dish.photos
    : dish?.imageUrl
      ? [dish.imageUrl]
      : [];
  const currentPhoto = photos[activePhotoIndex] || null;
  const isUnavailable = dish?.status === 'Unavailable';

  const hasNutrition = dish && [
    dish.calories,
    dish.proteins,
    dish.fats,
    dish.carbohydrates,
  ].some((value) => value != null);

  const sortedReviews = (() => {
    const list = Array.isArray(dish?.reviews) ? [...dish.reviews] : [];
    if (reviewSort === 'similarity' && session) return list;
    if (reviewSort === 'newest') {
      return list.sort((a, b) => new Date(b.editedAt || b.createdAt) - new Date(a.editedAt || a.createdAt));
    }
    if (reviewSort === 'oldest') {
      return list.sort((a, b) => new Date(a.editedAt || a.createdAt) - new Date(b.editedAt || b.createdAt));
    }
    if (reviewSort === 'highest') {
      return list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    }
    if (reviewSort === 'lowest') {
      return list.sort((a, b) => (a.rating ?? 6) - (b.rating ?? 6));
    }
    return list;
  })();

  return (
    <main className="dish-page-wrap">
      <div className="dish-page">
        <nav className="dish-page__nav" aria-label="Навігація сторінки страви">
          <button
            className="dish-page__back"
            type="button"
            onClick={() => navigate(-1)}
          >
            ← До меню
          </button>
          {dish && (
            <Link
              to={`/restaurants/${dish.restaurantId}`}
              className="dish-page__restaurant-crumb"
            >
              {dish.restaurantName} →
            </Link>
          )}
        </nav>

        {isLoading ? (
          <div className="dish-page__message" role="status">
            Завантажуємо деталі страви…
          </div>
        ) : error ? (
          <div className="dish-page__message dish-page__message--error" role="alert">
            {error}
          </div>
        ) : !dish ? (
          <div className="dish-page__message">
            <h1>Страву не знайдено</h1>
            <p>Можливо, її більше немає в актуальному меню.</p>
            <Link to="/dishes" className="dish-page__cta-link">
              До каталогу страв
            </Link>
          </div>
        ) : (
          <>
            <article className="dish-hero">
              <div className="dish-hero__media">
                <div className="dish-hero__photo-frame">
                  {currentPhoto && !imageFailed ? (
                    <img
                      src={currentPhoto}
                      alt={dish.title}
                      className={`dish-hero__image${isUnavailable ? ' dish-hero__image--unavailable' : ''}`}
                      onError={() => setImageFailed(true)}
                    />
                  ) : (
                    <div className="dish-hero__placeholder">
                      <span>Фото відсутнє</span>
                    </div>
                  )}

                  {isUnavailable && (
                    <span className="dish-hero__stop-pill">Недоступно</span>
                  )}
                </div>

                {photos.length > 1 && (
                  <div className="dish-hero__thumbs" role="group" aria-label="Фотографії страви">
                    {photos.map((photoUrl, index) => (
                      <button
                        key={photoUrl}
                        type="button"
                        className={
                          index === activePhotoIndex
                            ? 'dish-hero__thumb dish-hero__thumb--active'
                            : 'dish-hero__thumb'
                        }
                        onClick={() => {
                          setActivePhotoIndex(index);
                          setImageFailed(false);
                        }}
                      >
                        <img src={photoUrl} alt={`${dish.title} — фото ${index + 1}`} />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="dish-hero__info">
                <p className="dish-hero__eyebrow">
                  {dish.category || 'Страва меню'}
                  {dish.weight != null ? ` · ${dish.weight} г` : ''}
                </p>

                <h1 className="dish-hero__title">{dish.title}</h1>

                <p className="dish-hero__description">
                  {dish.description?.trim() || 'Опис страви ще не додано.'}
                </p>

                <div className="dish-hero__price-row">
                  <strong className="dish-hero__price">
                    {price ?? 'Ціну не вказано'}
                  </strong>
                  {isUnavailable && (
                    <span className="dish-hero__availability dish-hero__availability--unavailable">
                      Недоступно
                    </span>
                  )}
                </div>

                {session && (() => {
                  const { userTaste, dishTaste, match } = computeTasteProfile(dish);
                  const dims = [
                    { key: 'spiciness', label: 'Гострота' },
                    { key: 'sweetness', label: 'Солодкість' },
                    { key: 'saltiness', label: 'Солоність' },
                    { key: 'herbs', label: 'Пряність' },
                  ];
                  return (
                    <div className="dish-hero__taste-box">
                      <div className="dish-hero__taste-head">
                        <span>Збіг із вашим профілем</span>
                        <span className="dish-hero__match-pill">
                          ✦ {match}% збіг смаку
                        </span>
                      </div>

                      <div className="dish-hero__taste-bar" aria-hidden="true">
                        <div className="dish-hero__taste-fill" style={{ width: `${match}%` }} />
                      </div>

                      <p className="dish-hero__taste-note">
                        <strong>Ваші вподобання:</strong> {TASTE_LABELS[userTaste.spiciness]} гострота, {TASTE_LABELS[userTaste.herbs]} пряність.
                      </p>

                      <div className="dish-hero__taste-grid">
                        {dims.map((dim) => (
                          <div key={dim.key} className="dish-hero__taste-item">
                            <strong>{dim.label}</strong>
                            <span>Страва: {dishTaste[dim.key]}/5 · Ви: {userTaste[dim.key]}/5</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {(dish.ingredients?.length > 0 || hasNutrition) && (
                  <div className="dish-hero__extra-details">
                    {dish.ingredients?.length > 0 && (
                      <p className="dish-hero__ingredients-line">
                        <strong>Склад:</strong> {dish.ingredients.join(', ')}
                      </p>
                    )}

                    {hasNutrition && (
                      <dl className="dish-nutrition__grid dish-nutrition__grid--inline">
                        {dish.calories != null && (
                          <div>
                            <dt>Калорії</dt>
                            <dd>{dish.calories} ккал</dd>
                          </div>
                        )}
                        {dish.proteins != null && (
                          <div>
                            <dt>Білки</dt>
                            <dd>{dish.proteins} г</dd>
                          </div>
                        )}
                        {dish.fats != null && (
                          <div>
                            <dt>Жири</dt>
                            <dd>{dish.fats} г</dd>
                          </div>
                        )}
                        {dish.carbohydrates != null && (
                          <div>
                            <dt>Вуглеводи</dt>
                            <dd>{dish.carbohydrates} г</dd>
                          </div>
                        )}
                      </dl>
                    )}
                  </div>
                )}
              </div>
            </article>

            <section className="dish-reviews" aria-labelledby="dish-reviews-title">
              <div className="dish-reviews__header">
                <h2 id="dish-reviews-title">Відгуки</h2>

                <div className="dish-reviews__sort-wrap">
                  <label htmlFor="dish-review-sort" className="dish-reviews__sort-label">
                    Сортування
                  </label>
                  <div className="dish-reviews__sort-controls">
                    <select
                      id="dish-review-sort"
                      className="dish-reviews__sort-select"
                      value={reviewSort}
                      onChange={(event) => setReviewSort(event.target.value)}
                    >
                      <option value="similarity" disabled={!session}>
                        {session ? 'За збігом смаків' : 'За збігом смаків — потрібен вхід'}
                      </option>
                      <option value="newest">Спочатку новіші</option>
                      <option value="oldest">Спочатку старіші</option>
                      <option value="highest">Найвища оцінка (5 → 1)</option>
                      <option value="lowest">Найнижча оцінка (1 → 5)</option>
                    </select>
                    <button
                      type="button"
                      className="dish-reviews__sort-help-btn"
                      aria-label="Як працює сортування відгуків"
                      aria-expanded={showSortHelp}
                      onClick={() => setShowSortHelp((prev) => !prev)}
                    >
                      ?
                    </button>
                  </div>
                </div>
              </div>

              {showSortHelp && (
                <div className="dish-reviews__info-banner" role="note">
                  <span>
                    Для авторизованих користувачів відгуки автоматично ранжуються за схожістю смакового профілю з авторами відгуків.
                  </span>
                </div>
              )}

              {!session && (
                <div className="dish-reviews__info-banner">
                  <span>ⓘ Увійдіть, щоб бачити відгуки людей зі схожими смаками першими</span>
                  {onOpenAuth ? (
                    <button
                      type="button"
                      className="dish-reviews__banner-btn"
                      onClick={() => onOpenAuth('login')}
                    >
                      Увійти
                    </button>
                  ) : (
                    <Link to="/login" className="dish-reviews__banner-btn">
                      Увійти
                    </Link>
                  )}
                </div>
              )}

              <div className="dish-reviews__forms">
                <DishRating
                  dishId={dish.id}
                  session={session}
                  onChanged={refreshDish}
                  onOpenAuth={onOpenAuth}
                />

                <DishReviewForm
                  dishId={dish.id}
                  session={session}
                  onChanged={refreshDish}
                  onOpenAuth={onOpenAuth}
                />
              </div>

              {sortedReviews.length > 0 ? (
                <ul className="feedback-list">
                  {sortedReviews.map((review) => {
                    const author = review.authorName?.trim() || 'Гість';
                    const dateIso = review.editedAt || review.createdAt;
                    return (
                      <li key={review.id} className="feedback-item feedback-item--figma">
                        <div className="feedback-item__head">
                          <div className="feedback-item__author-line">
                            <h3 className="feedback-item__author">{author}</h3>
                            {review.tasteMatch != null && (
                              <span className="feedback-item__match-badge">
                                {Math.round(review.tasteMatch * 100)}% збіг смаків
                              </span>
                            )}
                            {review.editedAt && (
                              <span className="feedback-item__edited">змінено</span>
                            )}
                          </div>

                          <time className="feedback-item__date" dateTime={dateIso}>
                            {new Date(dateIso).toLocaleDateString('uk-UA', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </time>
                        </div>

                        {review.rating != null && (
                          <p
                            className="feedback-item__star-line"
                            aria-label={`Оцінка автора: ${review.rating} з 5`}
                          >
                            <span aria-hidden="true">☆</span> {review.rating} з 5
                          </p>
                        )}

                        <p className="feedback-item__text">{review.text}</p>

                        <ReviewActions
                          review={review}
                          session={session}
                          onChanged={refreshDish}
                        />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="feedback-empty">
                  <h3>Відгуків поки немає</h3>
                  <p>Гості поки не поділилися враженнями про цю страву.</p>
                </div>
              )}

              <div className="dish-reviews__all-link-wrap">
                <Link
                  to={`/restaurants/${restaurantId}/dishes/${dishId}/reviews`}
                  className="dish-reviews__all-link"
                >
                  Усі відгуки за сторінками →
                </Link>
              </div>
            </section>
          </>
        )}
      </div>

      {!isLoading && dish && session && (
        <div className="dish-related dish-related--recs">
          <DishRecommendations
            restaurantId={restaurantId}
            session={session}
            excludeDishId={dish.id}
            refreshKey={recommendationRefresh}
            titleId="dish-page-recommendations-title"
          />
        </div>
      )}

      {!isLoading && dish && relatedDishes.length > 0 && (
        <div className="dish-related-band">
          <section className="dish-related" aria-labelledby="dish-related-title">
            <div className="dish-related__head">
              <span className="sm-eyebrow">У цьому ж закладі</span>
              <h2 id="dish-related-title">Інші страви меню</h2>
            </div>

            <div className="dish-related__grid">
              {relatedDishes.map((item) => (
                <DishCard key={item.id} dish={item} />
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default Dish;

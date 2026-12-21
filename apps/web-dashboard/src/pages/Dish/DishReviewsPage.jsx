import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import dishesService from '../../services/dishesService';
import DishReviewForm from '../../components/Feedback/DishReviewForm';
import PublicReviews from '../../components/Feedback/PublicReviews';
import { apiErrorMessage } from '../../services/apiError';
import './Dish.css';

function DishReviewsPage({ session, onOpenAuth }) {
  const { restaurantId, dishId } = useParams();
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [reviewsRefresh, setReviewsRefresh] = useState(0);

  const requestKey = `${restaurantId}:${dishId}:${attempt}`;

  useEffect(() => {
    let active = true;

    dishesService
      .getDishById(restaurantId, dishId)
      .then((dish) => {
        if (active) setResult({ key: requestKey, dish, error: '' });
      })
      .catch((failure) => {
        if (active) {
          setResult({
            key: requestKey,
            dish: null,
            error: apiErrorMessage(
              failure,
              'Не вдалося завантажити страву.',
            ),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [restaurantId, dishId, requestKey]);

  const loading = result?.key !== requestKey;
  const dish = loading ? null : result.dish;
  const error = loading ? '' : result.error;

  return (
    <main className="dish-page">
      <nav className="dish-page__nav">
        <Link
          className="dish-page__back"
          to={`/restaurants/${restaurantId}/dishes/${dishId}`}
        >
          До картки страви
        </Link>
      </nav>

      <div className="dish-reviews__header">
        <div>
          <span className="sm-eyebrow">Думки гостей</span>
          <h1>Відгуки про страву</h1>
        </div>
      </div>

      {loading ? (
        <p className="dish-page__message" role="status">
          Завантажуємо страву…
        </p>
      ) : error ? (
        <div
          className="dish-page__message dish-page__message--error"
          role="alert"
        >
          <p>{error}</p>
          <button
            className="public-reviews__button"
            type="button"
            onClick={() => setAttempt((current) => current + 1)}
          >
            Спробувати ще раз
          </button>
        </div>
      ) : !dish ? (
        <p className="dish-page__message">Страву не знайдено.</p>
      ) : (
        <>
          <h2>{dish.title}</h2>

          <DishReviewForm
            dishId={dish.id}
            session={session}
            onOpenAuth={onOpenAuth}
            onChanged={() => setReviewsRefresh((current) => current + 1)}
          />

          <PublicReviews
            dishId={dish.id}
            session={session}
            refreshKey={reviewsRefresh}
          />
        </>
      )}
    </main>
  );
}

export default DishReviewsPage;
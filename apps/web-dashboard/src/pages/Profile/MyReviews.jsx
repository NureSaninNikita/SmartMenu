import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import profileReviewsService from '../../services/profileReviewsService';
import ReviewActions from '../../components/Feedback/ReviewActions';
import DishRating from '../../components/DishRating/DishRating';
import { apiErrorMessage } from '../../services/apiError';
import './MyReviews.css';

function ReviewImage({ src, title }) {
  const [failed, setFailed] = useState(false);

  return src && !failed ? (
    <img
      className="my-review__image"
      src={src}
      alt={title}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  ) : (
    <span className="my-review__image my-review__image--empty">
      Фото відсутнє
    </span>
  );
}

function MyReviews({ session }) {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    profileReviewsService.getMyReviews()
      .then((result) => {
        if (active) setReviews(result);
      })
      .catch((failure) => {
        if (active) {
          setError(
            apiErrorMessage(failure, 'Не вдалося завантажити ваші відгуки.'),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [attempt]);

  function updateReview(updated) {
    setReviews((current) =>
      current.map((review) =>
        review.id === updated.id
          ? { ...review, ...updated, target: review.target }
          : review,
      ),
    );
    setMessage('Відгук оновлено.');
  }

  function removeReview(reviewId) {
    setReviews((current) =>
      current.filter((review) => review.id !== reviewId),
    );
    setMessage('Відгук видалено. Ваші оцінки залишилися без змін.');
  }

  return (
    <>
      <span className="sm-eyebrow">Ваша активність</span>
      <h2 className="profile-panel__title">Мої відгуки</h2>

      {message && (
        <p className="feedback-alert feedback-alert--success" role="status">
          {message}
        </p>
      )}

      {loading ? (
        <div className="profile-empty-box" role="status">
          <p>Завантажуємо ваші відгуки…</p>
        </div>
      ) : error ? (
        <div className="feedback-alert feedback-alert--error" role="alert">
          <p>{error}</p>
          <button
            className="feedback-btn feedback-btn--secondary"
            type="button"
            onClick={() => {
              setError('');
              setLoading(true);
              setAttempt((current) => current + 1);
            }}
          >
            Спробувати ще раз
          </button>
        </div>
      ) : reviews.length === 0 ? (
        <div className="profile-empty-box">
          <h3 className="sm-serif">Відгуків поки немає</h3>
          <p>Ваші враження про страви та заклади з’являться тут.</p>
        </div>
      ) : (
        <ul className="feedback-list my-reviews-list">
          {reviews.map((review) => {
            const target = review.target;
            const dateIso = review.editedAt || review.createdAt;

            const targetUrl = target.available
              ? target.dishId
                ? `/restaurants/${target.restaurantId}/dishes/${target.dishId}`
                : `/restaurants/${target.restaurantId}?tab=reviews`
              : null;

            const image = (
              <ReviewImage
                key={target.imageUrl || 'empty'}
                src={target.imageUrl}
                title={target.title}
              />
            );

            return (
              <li key={review.id} className="feedback-item my-review">
                <div className="my-review__body">
                  <div className="my-review__heading">


                    <div className="feedback-item__meta my-review__meta">
                      <time dateTime={dateIso}>
                        {new Date(dateIso).toLocaleDateString('uk-UA', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </time>

                      {review.editedAt && (
                        <span className="feedback-item__edited">
                          змінено
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="my-review__title">
                    {targetUrl ? (
                      <Link to={targetUrl}>{target.title}</Link>
                    ) : (
                      target.title
                    )}
                  </h3>

                  {review.dishId && target.restaurantName && (
                    <Link
                      className="my-review__restaurant"
                      to={`/restaurants/${target.restaurantId}`}
                    >
                      {target.restaurantName} ↗
                    </Link>
                  )}

                  <p className="feedback-item__text my-review__text">
                    {review.text}
                  </p>
                </div>

                {targetUrl ? (
                  <Link
                    className="my-review__image-link"
                    to={targetUrl}
                    aria-label={`Відкрити: ${target.title}`}
                  >
                    {image}
                  </Link>
                ) : (
                  <div className="my-review__image-link">
                    {image}
                  </div>
                )}

                {review.dishId && target.available && (
                  <div className="my-review__rating">
                    <DishRating
                      dishId={review.dishId}
                      session={session}
                    />
                  </div>
                )}

                <div className="my-review__actions">
                  <ReviewActions
                    review={review}
                    session={session}
                    onUpdated={updateReview}
                    onDeleted={removeReview}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export default MyReviews;
import { useEffect, useState } from 'react';
import reviewService from '../../services/reviewService';
import { apiErrorMessage } from '../../services/apiError';
import ReviewActions from './ReviewActions';
import './Feedback.css';
import './PublicReviews.css';

const dateFormatter = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function ReviewItem({ review, session, onChanged }) {
  const author = review.authorName?.trim() || 'Гість';
  const isOwn =
    session?.user?.id != null &&
    String(session.user.id) === String(review.userId);

  return (
    <li className="feedback-item">
      <div className="feedback-item__head">
        <div className="feedback-item__author-wrap">
          <span className="feedback-item__avatar" aria-hidden="true">
            {author.charAt(0).toLocaleUpperCase('uk-UA')}
          </span>

          <div>
            <h3 className="feedback-item__author">{author}</h3>

            <div className="feedback-item__meta">
              <time dateTime={review.createdAt}>
                {dateFormatter.format(new Date(review.createdAt))}
              </time>

              {review.editedAt && (
                <span className="feedback-item__edited">змінено</span>
              )}
            </div>

            {session && (
              isOwn ? (
                <span className="public-reviews__match">
                  Ваш відгук
                </span>
              ) : review.tasteMatch != null ? (
                <span className="public-reviews__match">
                  Збіг смаків: {Math.round(review.tasteMatch * 100)}%
                </span>
              ) : (
                <span className="public-reviews__unknown">
                  Недостатньо даних для порівняння смаків
                </span>
              )
            )}
          </div>
        </div>

        {review.rating != null && (
          <span
            className="feedback-item__rating"
            aria-label={`Оцінка автора: ${review.rating} з 5`}
          >
            <span aria-hidden="true">★</span> {review.rating} / 5
          </span>
        )}
      </div>

      <p className="feedback-item__text">{review.text}</p>

      <ReviewActions
        review={review}
        session={session}
        onChanged={onChanged}
      />
    </li>
  );
}

function ReviewsContent({
  dishId,
  restaurantId,
  session,
  onChanged,
  pageSize,
}) {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);

  const requestKey = `${page}:${revision}`;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    reviewService
      .getPublicReviews({
        dishId,
        restaurantId,
        page,
        pageSize,
        signal: controller.signal,
      })
      .then((data) => {
        if (active) {
          setResult({ key: requestKey, data, error: '' });
        }
      })
      .catch((failure) => {
        if (active && !controller.signal.aborted) {
          setResult({
            key: requestKey,
            data: null,
            error: apiErrorMessage(
              failure,
              'Не вдалося завантажити відгуки.',
            ),
          });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [dishId, restaurantId, page, pageSize, requestKey]);

  function refreshReviews() {
    setPage(1);
    setRevision((current) => current + 1);

    return onChanged?.();
  }

  const loading = result?.key !== requestKey;
  const data = loading ? null : result.data;
  const error = loading ? '' : result.error;
  const pageCount = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  return (
    <div className="public-reviews">
      <p className="public-reviews__explanation">
        {data?.order === 'Similarity' ||
        (!data && session)
          ? 'Спочатку відгуки людей зі схожими смаками. За однакового збігу — новіші, без визначеного збігу — наприкінці.'
          : 'Спочатку нові відгуки. Увійдіть, щоб бачити першими відгуки людей зі схожими смаками.'}
      </p>

      {loading ? (
        <p className="public-reviews__message" role="status">
          Завантажуємо відгуки…
        </p>
      ) : error ? (
        <div className="public-reviews__message" role="alert">
          <p>{error}</p>

          <button
            className="public-reviews__button"
            type="button"
            onClick={() => setRevision((current) => current + 1)}
          >
            Спробувати ще раз
          </button>
        </div>
      ) : (
        <>
          <p className="public-reviews__count">
            Відгуків: {data.total}
          </p>

          {data.items.length > 0 ? (
            <ul className="feedback-list">
              {data.items.map((review) => (
                <ReviewItem
                  key={review.id}
                  review={review}
                  session={session}
                  onChanged={refreshReviews}
                />
              ))}
            </ul>
          ) : (
            <div className="feedback-empty">
              <h3>Відгуків на цій сторінці немає</h3>
              <p>
                {page === 1
                  ? 'Поділіться своїми враженнями першим.'
                  : 'Поверніться на попередню сторінку.'}
              </p>
            </div>
          )}

          {(pageCount > 1 || page > 1) && (
            <nav
              className="public-reviews__pagination"
              aria-label="Сторінки відгуків"
            >
              <button
                className="public-reviews__button"
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Назад
              </button>

              <span>
                Сторінка {page} · Усього сторінок: {pageCount}
              </span>

              <button
                className="public-reviews__button"
                type="button"
                disabled={page >= pageCount}
                onClick={() => setPage((current) => current + 1)}
              >
                Далі
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function PublicReviews({
  dishId,
  restaurantId,
  session,
  onChanged,
  refreshKey = 0,
  pageSize = 5,
}) {
  return (
    <ReviewsContent
      key={`${dishId || ''}:${restaurantId || ''}:${session?.user?.id || 'guest'}:${session?.token || ''}:${refreshKey}:${pageSize}`}
      dishId={dishId}
      restaurantId={restaurantId}
      session={session}
      onChanged={onChanged}
      pageSize={pageSize}
    />
  );
}

export default PublicReviews;
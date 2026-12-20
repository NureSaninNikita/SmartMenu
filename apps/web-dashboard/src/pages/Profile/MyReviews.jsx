import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import profileReviewsService from '../../services/profileReviewsService';
import { apiErrorMessage } from '../../services/apiError';
import ReviewHistoryDialog from './ReviewHistoryDialog';
import '../../components/Feedback/Feedback.css';
import './MyReviews.css';

const PAGE_SIZE = 2;

function ReviewIcon({ name }) {
  const paths = {
    edit: 'M12 20H4v-4L16 4l4 4-12 12M14 6l4 4',
    delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7',
    lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
    star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z',
  };

  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

function ReviewCard({ review, onAction }) {
  const title = review.targetName || (review.dishId != null ? 'Страва' : 'Заклад');
  const status = review.isArchived ? 'Страву архівовано' : null;
  const hidden = review.status === 'Hidden';

  return (
    <li className="feedback-item my-review">
      <div className="my-review__heading">
        <div className="my-review__heading-main">
          <h3 className="my-review__title">
            {review.targetUrl && !review.isArchived
              ? <Link to={review.targetUrl}>{title}</Link>
              : title}
          </h3>
          {status && <span className="my-review__status">{status}</span>}
          {hidden && <span className="my-review__status">Відгук приховано</span>}
        </div>
        <div className="my-review__actions">
          <button type="button" aria-label={`Редагувати відгук: ${title}`}
            className="my-review__icon-button" onClick={() => onAction('edit', review)}>
            <ReviewIcon name="edit" />
          </button>
          <button type="button" aria-label={`Видалити відгук: ${title}`}
            className="my-review__icon-button" onClick={() => onAction('delete', review)}>
            <ReviewIcon name="delete" />
          </button>
        </div>
      </div>
      <div className="my-review__meta">
        <time dateTime={review.createdAt}>
          {new Date(review.createdAt).toLocaleDateString('uk-UA', {
            day: 'numeric', month: 'short', year: 'numeric',
          })}
        </time>
        {review.editedAt && <span className="feedback-item__edited">Змінено</span>}
      </div>
      {review.rating != null && (
        <p className="my-review__rating" aria-label={`Оцінка: ${review.rating} з 5`}>
          {review.rating} <ReviewIcon name="star" />
        </p>
      )}
      <p className="my-review__text">{review.text}</p>
      {!review.targetUrl && (
        <button type="button" className="my-review__unavailable" disabled>
          <ReviewIcon name="lock" />
          {review.dishId != null ? 'Відкрити в меню' : 'Відкрити заклад'}
        </button>
      )}
    </li>
  );
}

function HistoryPage({ page, message, onPageChange, onReload, onMessage }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [action, setAction] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    profileReviewsService.getMyReviewHistory({
      page, pageSize: PAGE_SIZE, signal: controller.signal,
    }).then((data) => {
      if (controller.signal.aborted) return;

      const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize));
      if (page > lastPage) {
        onPageChange(lastPage, false);
      } else {
        setResult(data);
      }
    }).catch((failure) => {
      if (!controller.signal.aborted) {
        setError(apiErrorMessage(failure, 'Не вдалося завантажити відгуки.'));
      }
    });

    return () => controller.abort();
  }, [page, onPageChange]);

  function applyChange(patch) {
    setResult((current) => ({
      ...current,
      items: current.items.map((review) => {
        if (review.id === patch.id) return { ...review, ...patch };
        if (patch.dishId != null && patch.rating != null && review.dishId === patch.dishId) {
          return { ...review, rating: patch.rating };
        }
        return review;
      }),
    }));
  }

  const pageCount = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;

  return (
    <div className="my-reviews">
      <div className="my-reviews__header">
        <h2>Історія моїх відгуків</h2>
        {result && <span className="my-reviews__count">Усього: {result.total}</span>}
      </div>
      {message && <p className="feedback-alert my-reviews__success" role="status">{message}</p>}
      {error ? (
        <div className="feedback-alert feedback-alert--error my-reviews__error" role="alert">
          <strong>Не вдалося завантажити відгуки.</strong>
          <p>{error}</p>
          <button type="button" className="feedback-btn feedback-btn--secondary" onClick={onReload}>
            Повторити спробу
          </button>
        </div>
      ) : !result ? (
        <p className="my-reviews__empty" role="status">Завантажуємо ваші відгуки…</p>
      ) : !result.items.length ? (
        <p className="my-reviews__empty">Ви ще не залишили відгуків.</p>
      ) : (
        <>
          <ul className="feedback-list my-reviews-list">
            {result.items.map((review) => (
              <ReviewCard key={review.id} review={review}
                onAction={(kind, selected) => {
                  onMessage('');
                  setAction({ kind, review: selected });
                }} />
            ))}
          </ul>
          {pageCount > 1 && (
            <nav className="my-reviews-pagination" aria-label="Сторінки відгуків">
              <button type="button" className="feedback-btn feedback-btn--secondary"
                disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
                Попередня
              </button>
              <span>Сторінка {page} з {pageCount}</span>
              <button type="button" className="feedback-btn feedback-btn--secondary"
                disabled={page >= pageCount} onClick={() => onPageChange(page + 1)}>
                Наступна
              </button>
            </nav>
          )}
        </>
      )}
      {action && (
        <ReviewHistoryDialog
          kind={action.kind}
          review={action.review}
          onPatched={applyChange}
          onCancel={(notice) => {
            setAction(null);
            if (notice) onMessage(notice);
          }}
          onSaved={() => {
            setAction(null);
            onMessage('Відгук оновлено.');
          }}
          onDeleted={() => {
            setAction(null);
            onMessage('Відгук видалено.');
            onReload();
          }}
        />
      )}
    </div>
  );
}

export default function MyReviews() {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState('');

  function reload() {
    setRevision((value) => value + 1);
  }

  // A stable callback prevents status messages from restarting the current request.
  const changePage = useCallback((nextPage, clearMessage = true) => {
    if (clearMessage) setMessage('');
    setPage(nextPage);
  }, []);

  return (
    <HistoryPage key={`${page}:${revision}`} page={page} message={message}
      onPageChange={changePage} onReload={reload} onMessage={setMessage} />
  );
}

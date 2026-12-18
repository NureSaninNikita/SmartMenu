import { useEffect, useState } from 'react';
import reviewModerationService from '../../services/reviewModerationService';
import { apiErrorMessage } from '../../services/apiError';
import ReviewModerationDialog from './ReviewModerationDialog';
import './AdminReviews.css';
import ReviewTarget from './ReviewTarget';

const statuses = {
  Published: {
    label: 'Опублікований',
    className: 'admin-status--active',
  },
  Hidden: {
    label: 'Прихований',
    className: 'admin-status--pending',
  },
  Removed: {
    label: 'Видалений',
    className: 'admin-status--inactive',
  },
};

const dateFormatter = new Intl.DateTimeFormat('uk-UA', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatDate(value) {
  if (!value) return '—';

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date);
}

function ReviewsList({ status, page, onPageChange, onModerate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    reviewModerationService
      .getReviews({
        status,
        page,
        signal: controller.signal,
      })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((failure) => {
        if (active && !controller.signal.aborted) {
          setError(
            apiErrorMessage(failure, 'Не вдалося завантажити відгуки.'),
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [status, page, attempt]);

  if (isLoading) {
    return (
      <p className="admin-message" role="status">
        Завантажуємо відгуки…
      </p>
    );
  }

  if (error) {
    return (
      <div className="admin-message admin-message--error" role="alert">
        <p>{error}</p>
        <button
          className="admin-button"
          type="button"
          onClick={() => {
            setError('');
            setIsLoading(true);
            setAttempt((current) => current + 1);
          }}
        >
          Спробувати ще раз
        </button>
      </div>
    );
  }

  if (!data) return null;

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <>
      <p className="admin-section__count">
        Усього: {data.total}
      </p>

      {data.items.length === 0 ? (
        <p className="admin-message">
          На цій сторінці відгуків немає.
        </p>
      ) : (
        <div className="admin-table-wrapper admin-reviews__table-wrapper">
          <table className="admin-table admin-reviews__table">
            <thead>
              <tr>
                <th scope="col">Автор і дата</th>
                <th scope="col">Відгук</th>
                <th scope="col">Статус</th>
                <th scope="col">Дії</th>
              </tr>
            </thead>

            <tbody>
              {data.items.map((review) => {
                const statusInfo = statuses[review.status];
                const canModerate =
                  review.status !== 'Removed' && !review.authorDeletedAt;

                return (
                  <tr key={review.id}>
                    <th scope="row">
                      <span className="admin-table__name">
                        {review.authorName}
                      </span>

                      <span className="admin-table__secondary">
                        {formatDate(review.createdAt)}
                      </span>

                      {review.editedAt && (
                        <span className="admin-table__secondary">
                          Змінено: {formatDate(review.editedAt)}
                        </span>
                      )}
                    </th>

                    <td>
                      <ReviewTarget review={review} />

                      {review.rating != null && (
                        <span className="admin-reviews__rating">
                          ★ {review.rating} / 5
                        </span>
                      )}

                      <p className="admin-reviews__text">
                        {review.text}
                      </p>
                    </td>

                    <td>
                      <span
                        className={`admin-status ${statusInfo?.className || ''}`}
                      >
                        {statusInfo?.label || review.status}
                      </span>

                      {review.authorDeletedAt && (
                        <span className="admin-table__secondary">
                          Видалено автором
                        </span>
                      )}
                    </td>

                    <td>
                      {canModerate ? (
                        <div className="admin-table__actions">
                          {review.status === 'Published' && (
                            <button
                              className="admin-button"
                              type="button"
                              onClick={() => onModerate(review, 'Hide')}
                            >
                              Приховати
                            </button>
                          )}

                          {review.status === 'Hidden' && (
                            <button
                              className="admin-button"
                              type="button"
                              onClick={() => onModerate(review, 'Restore')}
                            >
                              Відновити
                            </button>
                          )}

                          <button
                            className="admin-button admin-button--danger"
                            type="button"
                            onClick={() => onModerate(review, 'Remove')}
                          >
                            Видалити
                          </button>
                        </div>
                      ) : (
                        <span className="admin-table__secondary">
                          Модерація недоступна
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {(totalPages > 1 || page > 1) && (
        <nav className="admin-pagination" aria-label="Сторінки відгуків">
          <button
            className="admin-button"
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            ← Назад
          </button>

          <span>
            Сторінка {page} · Усього сторінок: {totalPages}
          </span>

          <button
            className="admin-button"
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            Далі →
          </button>
        </nav>
      )}
    </>
  );
}

function AdminReviews() {
  const [status, setStatus] = useState('Published');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [decision, setDecision] = useState(null);
  const [message, setMessage] = useState('');

  function openModeration(review, action) {
    setMessage('');
    setDecision({ review, action });
  }

  return (
    <section className="admin-section admin-reviews">
      <div className="admin-section__heading">
        <div>
          <h2>Модерація відгуків</h2>
          <p>
            Керуйте публікацією відгуків із фіксацією причини рішення.
          </p>
        </div>
      </div>

      <div className="admin-toolbar">
        <label className="admin-form__field">
          Статус відгуку
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
              setMessage('');
            }}
          >
            <option value="">Усі статуси</option>
            {Object.entries(statuses).map(([value, item]) => (
              <option key={value} value={value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {message && (
        <p className="admin-message admin-message--success" role="status">
          {message}
        </p>
      )}

      <ReviewsList
        key={`${status}-${page}-${revision}`}
        status={status}
        page={page}
        onPageChange={setPage}
        onModerate={openModeration}
      />

      {decision && (
        <ReviewModerationDialog
          review={decision.review}
          action={decision.action}
          onCancel={() => setDecision(null)}
          onSaved={() => {
            setDecision(null);
            setMessage('Рішення збережено. Оцінка страви не змінена.');
            setPage(1);
            setRevision((current) => current + 1);
          }}
        />
      )}
    </section>
  );
}

export default AdminReviews;
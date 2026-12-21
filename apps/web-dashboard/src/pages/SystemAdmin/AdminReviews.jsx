import { useEffect, useState } from 'react';
import reviewModerationService from '../../services/reviewModerationService';
import { apiErrorMessage } from '../../services/apiError';
import ReviewModerationDialog from './ReviewModerationDialog';
import './AdminReviews.css';
import ReviewTarget from './ReviewTarget';

const statuses = {
  Published: {
    label: 'Опубліковано',
    tabLabel: 'Опубліковані',
    className: 'admin-status--active',
  },
  Hidden: {
    label: 'Приховано',
    tabLabel: 'Приховані',
    className: 'admin-status--pending',
  },
  Removed: {
    label: 'Вилучено',
    tabLabel: 'Вилучені',
    className: 'admin-status--inactive',
  },
};

const dateFormatter = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date);
}

function ReviewsList({ status, page, search, onPageChange, onModerate, onSelectDetail }) {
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
      <div className="admin-card__empty" role="status">
        Завантажуємо відгуки…
      </div>
    );
  }

  if (error) {
    return (
      <div className="admin-card__empty" role="alert">
        <p style={{ color: 'var(--danger-text)', marginBottom: 10 }}>{error}</p>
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

  const q = search.trim().toLocaleLowerCase('uk-UA');
  const visibleItems = data.items.filter((review) => {
    if (!q) return true;
    return [review.authorName, review.text, String(review.dishId ?? ''), String(review.restaurantId ?? '')]
      .some((val) => (val || '').toLocaleLowerCase('uk-UA').includes(q));
  });

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <>
      {visibleItems.length === 0 ? (
        <div className="admin-card__empty">
          {data.items.length === 0
            ? 'На цій сторінці відгуків немає.'
            : 'За пошуковим запитом на цій сторінці відгуків не знайдено.'}
        </div>
      ) : (
        <div className="admin-card__table-scroll">
          <table className="admin-table admin-table--inside-card admin-reviews__table">
            <thead>
              <tr>
                <th scope="col">Автор</th>
                <th scope="col">Страва та заклад</th>
                <th scope="col">Текст відгуку</th>
                <th scope="col">Оцінка</th>
                <th scope="col">Дата</th>
                <th scope="col">Статус</th>
                <th scope="col">Дії</th>
              </tr>
            </thead>

            <tbody>
              {visibleItems.map((review) => {
                const statusInfo = statuses[review.status];
                const canModerate =
                  review.status !== 'Removed' && !review.authorDeletedAt;

                return (
                  <tr
                    key={review.id}
                    className="admin-table__row-clickable"
                    onClick={() => onSelectDetail(review)}
                  >
                    <th scope="row">
                      <span className="admin-table__name">{review.authorName}</span>
                      {review.authorDeletedAt && (
                        <span className="admin-table__secondary">Видалено автором</span>
                      )}
                    </th>

                    <td>
                      <ReviewTarget review={review} />
                    </td>

                    <td>
                      <p className="admin-reviews__text">{review.text}</p>
                    </td>

                    <td>
                      {review.rating != null ? (
                        <span className="admin-reviews__rating">☆ {review.rating}</span>
                      ) : (
                        <span className="admin-table__secondary">—</span>
                      )}
                    </td>

                    <td>
                      <span className="admin-table__date">{formatDate(review.createdAt)}</span>
                    </td>

                    <td>
                      <span className={`admin-status ${statusInfo?.className || ''}`}>
                        {statusInfo?.label || review.status}
                      </span>
                    </td>

                    <td onClick={(event) => event.stopPropagation()}>
                      {canModerate ? (
                        <div className="admin-table__compact-actions">
                          {review.status === 'Published' && (
                            <button
                              className="admin-inline-icon-btn"
                              type="button"
                              onClick={() => onModerate(review, 'Hide')}
                            >
                              ⊘ Приховати
                            </button>
                          )}

                          {review.status === 'Hidden' && (
                            <button
                              className="admin-button admin-button--sm admin-button--mint"
                              type="button"
                              onClick={() => onModerate(review, 'Restore')}
                            >
                              Відновити
                            </button>
                          )}

                          <button
                            className="admin-trash-btn"
                            type="button"
                            aria-label="Видалити відгук"
                            title="Вилучити відгук"
                            onClick={() => onModerate(review, 'Remove')}
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" />
                            </svg>
                          </button>
                        </div>
                      ) : (
                        <button
                          className="admin-icon-btn"
                          type="button"
                          aria-label="Деталі відгуку"
                          onClick={() => onSelectDetail(review)}
                        >
                          ⋯
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="admin-card__footer admin-card__footer--split">
        <span>Показано {visibleItems.length} з {data.total} відгуків</span>
        {(totalPages > 1 || page > 1) && (
          <nav className="admin-pagination admin-pagination--inline" aria-label="Сторінки відгуків">
            <button
              className="admin-button admin-button--sm"
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              ← Назад
            </button>
            <span>Сторінка {page} з {totalPages}</span>
            <button
              className="admin-button admin-button--sm"
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              Далі →
            </button>
          </nav>
        )}
      </div>
    </>
  );
}

function AdminReviews() {
  const [status, setStatus] = useState('Published');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [revision, setRevision] = useState(0);
  const [decision, setDecision] = useState(null);
  const [detailReview, setDetailReview] = useState(null);
  const [message, setMessage] = useState('');
  const [counts, setCounts] = useState({ Published: null, Hidden: null, Removed: null, All: null });

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    Promise.all([
      reviewModerationService.getReviews({ status: 'Published', page: 1, pageSize: 1, signal: controller.signal }),
      reviewModerationService.getReviews({ status: 'Hidden', page: 1, pageSize: 1, signal: controller.signal }),
      reviewModerationService.getReviews({ status: 'Removed', page: 1, pageSize: 1, signal: controller.signal }),
      reviewModerationService.getReviews({ status: '', page: 1, pageSize: 1, signal: controller.signal }),
    ])
      .then(([pub, hid, rem, all]) => {
        if (!active) return;
        setCounts({
          Published: pub.total,
          Hidden: hid.total,
          Removed: rem.total,
          All: all.total,
        });
      })
      .catch(() => {
        // KPI totals are non-blocking
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [revision]);

  function openModeration(review, action) {
    setMessage('');
    setDetailReview(null);
    setDecision({ review, action });
  }

  return (
    <section className="admin-section admin-reviews">
      <div className="admin-section__heading">
        <div>
          <h2>Модерація відгуків</h2>
          <p>Переглядайте відгуки та керуйте їх видимістю в каталозі.</p>
        </div>
      </div>

      <div className="admin-kpi-grid admin-kpi-grid--2x2">
        <button
          type="button"
          className={`admin-kpi-card${status === '' ? ' admin-kpi-card--selected' : ''}`}
          onClick={() => { setStatus(''); setPage(1); }}
        >
          <span className="admin-kpi-card__icon admin-kpi-card__icon--amber" aria-hidden="true">◷</span>
          <div className="admin-kpi-card__meta">
            <span>Усі відгуки</span>
            <strong>{counts.All ?? '—'}</strong>
          </div>
        </button>

        <button
          type="button"
          className={`admin-kpi-card${status === 'Published' ? ' admin-kpi-card--selected' : ''}`}
          onClick={() => { setStatus('Published'); setPage(1); }}
        >
          <span className="admin-kpi-card__icon admin-kpi-card__icon--teal" aria-hidden="true">✓</span>
          <div className="admin-kpi-card__meta">
            <span>Опубліковані</span>
            <strong>{counts.Published ?? '—'}</strong>
          </div>
        </button>

        <button
          type="button"
          className={`admin-kpi-card${status === 'Hidden' ? ' admin-kpi-card--selected' : ''}`}
          onClick={() => { setStatus('Hidden'); setPage(1); }}
        >
          <span className="admin-kpi-card__icon admin-kpi-card__icon--slate" aria-hidden="true">⊘</span>
          <div className="admin-kpi-card__meta">
            <span>Приховані</span>
            <strong>{counts.Hidden ?? '—'}</strong>
          </div>
        </button>

        <button
          type="button"
          className={`admin-kpi-card${status === 'Removed' ? ' admin-kpi-card--selected' : ''}`}
          onClick={() => { setStatus('Removed'); setPage(1); }}
        >
          <span className="admin-kpi-card__icon admin-kpi-card__icon--coral" aria-hidden="true">✕</span>
          <div className="admin-kpi-card__meta">
            <span>Вилучені</span>
            <strong>{counts.Removed ?? '—'}</strong>
          </div>
        </button>
      </div>

      {message && (
        <p className="admin-message admin-message--success" role="status">
          {message}
        </p>
      )}

      <div className="admin-card">
        <div className="admin-card__top">
          <h3 className="admin-card__title">Список відгуків</h3>
          <div className="admin-search-box">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              aria-label="Пошук відгуків"
              placeholder="Пошук за автором, стравою або текстом..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>

        <div className="admin-tabs" role="tablist" aria-label="Статус відгуків">
          {[
            { value: 'Published', label: `Опубліковані${counts.Published != null ? ` (${counts.Published})` : ''}` },
            { value: 'Hidden', label: `Приховані${counts.Hidden != null ? ` (${counts.Hidden})` : ''}` },
            { value: 'Removed', label: `Вилучені${counts.Removed != null ? ` (${counts.Removed})` : ''}` },
            { value: '', label: `Усі відгуки${counts.All != null ? ` (${counts.All})` : ''}` },
          ].map((tab) => (
            <button
              key={tab.value || 'all'}
              type="button"
              role="tab"
              aria-selected={status === tab.value}
              className={`admin-tab${status === tab.value ? ' admin-tab--active' : ''}`}
              onClick={() => {
                setStatus(tab.value);
                setPage(1);
                setMessage('');
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="admin-card__hint-strip">
          ⓘ Нові відгуки вже видимі гостям. Модерація приховує або вилучає порушення без зміни числової оцінки страви.
        </div>

        <ReviewsList
          key={`${status}-${page}-${revision}`}
          status={status}
          page={page}
          search={search}
          onPageChange={setPage}
          onModerate={openModeration}
          onSelectDetail={setDetailReview}
        />
      </div>

      {detailReview && (
        <div
          className="admin-drawer-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setDetailReview(null);
          }}
        >
          <aside className="admin-drawer" role="dialog" aria-label="Деталі відгуку">
            <div className="admin-drawer__head">
              <h3>Деталі відгуку</h3>
              <button
                type="button"
                className="admin-drawer__close"
                aria-label="Закрити"
                onClick={() => setDetailReview(null)}
              >
                ×
              </button>
            </div>

            <div className="admin-drawer__author">
              <strong>{detailReview.authorName}</strong>
              <ReviewTarget review={detailReview} />
              <span className={`admin-status ${statuses[detailReview.status]?.className || ''}`}>
                {statuses[detailReview.status]?.label || detailReview.status}
              </span>
            </div>

            <div className="admin-drawer__box">
              <div className="admin-drawer__box-meta">
                <span>{detailReview.rating != null ? `☆ ${detailReview.rating} з 5` : 'Без оцінки'}</span>
                <span>{formatDate(detailReview.createdAt)}</span>
              </div>
              <p>{detailReview.text}</p>
            </div>

            {detailReview.status !== 'Removed' && !detailReview.authorDeletedAt && (
              <div className="admin-drawer__box">
                <h4>Дії модератора</h4>
                <div className="admin-drawer__actions">
                  {detailReview.status === 'Published' && (
                    <button
                      type="button"
                      className="admin-button"
                      onClick={() => openModeration(detailReview, 'Hide')}
                    >
                      Приховати
                    </button>
                  )}
                  {detailReview.status === 'Hidden' && (
                    <button
                      type="button"
                      className="admin-button admin-button--mint"
                      onClick={() => openModeration(detailReview, 'Restore')}
                    >
                      Відновити
                    </button>
                  )}
                  <button
                    type="button"
                    className="admin-button admin-button--danger"
                    onClick={() => openModeration(detailReview, 'Remove')}
                  >
                    Вилучити з публічного доступу
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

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

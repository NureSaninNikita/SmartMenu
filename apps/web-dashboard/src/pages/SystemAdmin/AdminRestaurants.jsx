import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import adminService from '../../services/adminService';
import restaurantModerationService from '../../services/restaurantModerationService';
import { apiErrorMessage } from '../../services/apiError';
import RestaurantForm from './RestaurantForm';
import RestaurantModerationDialog from './RestaurantModerationDialog';

const statusLabels = {
  Pending: 'Очікує перевірки',
  Active: 'Опубліковано',
  Inactive: 'Деактивовано',
};

const datePartFormatter = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const timePartFormatter = new Intl.DateTimeFormat('uk-UA', {
  hour: '2-digit',
  minute: '2-digit',
});

function formatSplitDate(value) {
  if (!value) return { date: '—', time: '' };
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return { date: '—', time: '' };
  return { date: datePartFormatter.format(d), time: timePartFormatter.format(d) };
}

function RestaurantDetailDrawer({ restaurant, pending, onClose, onEdit, onModerate }) {
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    restaurantModerationService
      .getHistory(restaurant.id, controller.signal)
      .then((items) => {
        if (active) setHistory(Array.isArray(items) ? items : []);
      })
      .catch(() => {
        if (active) setHistory([]);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [restaurant.id]);

  return (
    <div
      className="admin-drawer-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="admin-drawer" role="dialog" aria-label="Деталі закладу">
        <div className="admin-drawer__head">
          <h3>Деталі закладу</h3>
          <button
            type="button"
            className="admin-drawer__close"
            aria-label="Закрити"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="admin-drawer__place-head">
          <span className="admin-place-cell__icon" aria-hidden="true">🍽</span>
          <div>
            <strong>{restaurant.name}</strong>
            <p className="admin-table__secondary">
              {[restaurant.city, restaurant.address].filter(Boolean).join(', ') || 'Адресу не вказано'}
            </p>
            <span className={`admin-status admin-status--dot admin-status--${restaurant.status.toLowerCase()}`}>
              {statusLabels[restaurant.status] || restaurant.status}
            </span>
          </div>
        </div>

        <div className="admin-drawer__box">
          <h4>Дії модератора</h4>
          <div className="admin-drawer__action-list">
            {restaurant.status !== 'Active' && (
              <button
                type="button"
                className="admin-drawer__action-link admin-drawer__action-link--teal"
                disabled={pending}
                onClick={() => onModerate(restaurant, 'Publish')}
              >
                ✓ Опублікувати
              </button>
            )}
            {restaurant.status !== 'Pending' && (
              <button
                type="button"
                className="admin-drawer__action-link admin-drawer__action-link--teal"
                disabled={pending}
                onClick={() => onModerate(restaurant, 'ReturnToPending')}
              >
                ◷ Повернути на перевірку
              </button>
            )}
            {restaurant.status !== 'Inactive' && (
              <button
                type="button"
                className="admin-drawer__action-link admin-drawer__action-link--danger"
                disabled={pending}
                onClick={() => onModerate(restaurant, 'Deactivate')}
              >
                ⊘ Деактивувати
              </button>
            )}
            <button
              type="button"
              className="admin-drawer__action-link"
              disabled={pending}
              onClick={() => onEdit(restaurant)}
            >
              ✎ Редагувати дані закладу
            </button>
            {restaurant.status === 'Active' && (
              <Link
                className="admin-drawer__action-link"
                to={`/restaurants/${restaurant.id}`}
              >
                ↗ Відкрити меню закладу
              </Link>
            )}
          </div>
        </div>

        <div className="admin-drawer__history">
          <h4>Історія рішень модераторів</h4>
          {loadingHistory ? (
            <p className="admin-drawer__history-empty">Завантажуємо історію…</p>
          ) : history.length === 0 ? (
            <p className="admin-drawer__history-empty">Рішень модераторів ще немає.</p>
          ) : (
            <ul className="admin-drawer__timeline">
              {history.map((item) => {
                const when = formatSplitDate(item.createdAt);
                return (
                  <li key={item.id}>
                    <div className="admin-drawer__timeline-top">
                      <strong>{item.moderatorName || 'Модератор'}</strong>
                      <span>{when.date}{when.time ? ` · ${when.time}` : ''}</span>
                    </div>
                    <div className="admin-drawer__timeline-statuses">
                      <span className={`admin-status admin-status--dot admin-status--${(item.previousStatus || '').toLowerCase()}`}>
                        {statusLabels[item.previousStatus] || item.previousStatus}
                      </span>
                      <span aria-hidden="true">›</span>
                      <span className={`admin-status admin-status--dot admin-status--${(item.newStatus || '').toLowerCase()}`}>
                        {statusLabels[item.newStatus] || item.newStatus}
                      </span>
                    </div>
                    {item.reason && <p>{item.reason}</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}

function AdminRestaurants() {
  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const [editor, setEditor] = useState(null);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState('');
  const [message, setMessage] = useState('');

  const operationInProgress = useRef(false);
  const editorRef = useRef(null);
  const [decision, setDecision] = useState(null);
  const [historyRestaurant, setHistoryRestaurant] = useState(null);

  const normalizedSearch = search.trim().toLocaleLowerCase('uk-UA');

  const filteredRestaurants = restaurants.filter((restaurant) => {
    const matchesStatus = !status || restaurant.status === status;

    const matchesSearch = [
      restaurant.name,
      restaurant.city,
      restaurant.address,
    ].some((value) =>
      (value || '').toLocaleLowerCase('uk-UA').includes(normalizedSearch)
    );

    return matchesStatus && matchesSearch;
  });

  useEffect(() => {
    let active = true;

    async function loadRestaurants() {
      try {
        const result = await adminService.getRestaurants();

        if (active) {
          setRestaurants(result);
          setLoadError('');
        }
      } catch (failure) {
        if (active) {
          setLoadError(
            apiErrorMessage(failure, 'Не вдалося завантажити заклади.')
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadRestaurants();

    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (!editor) return;

    const frameId = window.requestAnimationFrame(() => {
      editorRef.current?.focus();
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [editor]);

  function openEditor(restaurant = null) {
    setActionError('');
    setMessage('');

    setEditor(
      restaurant
        ? { mode: 'edit', restaurant }
        : { mode: 'create', restaurant: null }
    );
  }

  function closeEditor() {
    if (operationInProgress.current) return;

    setEditor(null);
    setActionError('');
  }

  function reloadRestaurants() {
    setLoading(true);
    setLoadError('');
    setReloadKey((current) => current + 1);
  }

  async function saveRestaurant(values) {
    if (!editor || operationInProgress.current) return;

    operationInProgress.current = true;
    setPending(true);
    setActionError('');
    setMessage('');

    try {
      if (editor.mode === 'edit') {
        const updated = await adminService.updateRestaurant(
          editor.restaurant.id,
          values
        );

        setRestaurants((current) =>
          current.map((restaurant) =>
            restaurant.id === updated.id ? updated : restaurant
          )
        );

        setMessage(`Зміни закладу «${updated.name}» збережено.`);
      } else {
        const created = await adminService.createRestaurant(values);

        setRestaurants((current) => [...current, created]);
        setMessage(`Заклад «${created.name}» створено.`);
      }

      setEditor(null);
    } catch (failure) {
      setActionError(
        apiErrorMessage(failure, 'Не вдалося зберегти заклад.')
      );
    } finally {
      operationInProgress.current = false;
      setPending(false);
    }
  }

  function openModeration(restaurant, action) {
    if (operationInProgress.current || editor) return;

    setActionError('');
    setMessage('');
    setDecision({ restaurant, action });
  }

  function handleModerated(updated) {
    setRestaurants((current) =>
      current.map((restaurant) =>
        restaurant.id === updated.id ? updated : restaurant,
      ),
    );

    setDecision(null);
    setHistoryRestaurant(null);
    setMessage(`Статус закладу «${updated.name}» оновлено.`);
  }

  const activeCount = restaurants.filter((r) => r.status === 'Active').length;
  const pendingCount = restaurants.filter((r) => r.status === 'Pending').length;
  const inactiveCount = restaurants.filter((r) => r.status === 'Inactive').length;

  return (
    <section className="admin-section" aria-labelledby="admin-restaurants-title">
      <header className="admin-section__heading">
        <div>
          <h2 id="admin-restaurants-title">Модерація закладів</h2>
          <p>Перевіряйте заклади та керуйте їх публікацією в каталозі SmartMenu.</p>
        </div>

        <button
          className="admin-button admin-button--primary"
          type="button"
          disabled={loading || pending || Boolean(editor)}
          onClick={() => openEditor()}
        >
          + Додати заклад
        </button>
      </header>

      <div className="admin-kpi-grid admin-kpi-grid--3">
        <button
          type="button"
          className={`admin-kpi-card${status === 'Active' ? ' admin-kpi-card--selected' : ''}`}
          onClick={() => setStatus(status === 'Active' ? '' : 'Active')}
        >
          <span className="admin-kpi-card__icon admin-kpi-card__icon--teal" aria-hidden="true">✓</span>
          <div className="admin-kpi-card__meta">
            <span>Опубліковано</span>
            <strong>{activeCount}</strong>
          </div>
        </button>

        <button
          type="button"
          className={`admin-kpi-card${status === 'Pending' ? ' admin-kpi-card--selected' : ''}`}
          onClick={() => setStatus(status === 'Pending' ? '' : 'Pending')}
        >
          <span className="admin-kpi-card__icon admin-kpi-card__icon--amber" aria-hidden="true">◷</span>
          <div className="admin-kpi-card__meta">
            <span>Очікує перевірки</span>
            <strong>{pendingCount}</strong>
          </div>
        </button>

        <button
          type="button"
          className={`admin-kpi-card${status === 'Inactive' ? ' admin-kpi-card--selected' : ''}`}
          onClick={() => setStatus(status === 'Inactive' ? '' : 'Inactive')}
        >
          <span className="admin-kpi-card__icon admin-kpi-card__icon--coral" aria-hidden="true">⊘</span>
          <div className="admin-kpi-card__meta">
            <span>Деактивовано</span>
            <strong>{inactiveCount}</strong>
          </div>
        </button>
      </div>

      {message && (
        <p className="admin-message admin-message--success" role="status">
          {message}
        </p>
      )}

      {historyRestaurant && (
        <RestaurantDetailDrawer
          key={historyRestaurant.id}
          restaurant={historyRestaurant}
          pending={pending}
          onClose={() => setHistoryRestaurant(null)}
          onEdit={(rest) => {
            setHistoryRestaurant(null);
            openEditor(rest);
          }}
          onModerate={(rest, action) => {
            setHistoryRestaurant(null);
            openModeration(rest, action);
          }}
        />
      )}
      {editor && (
        <div
          className="admin-section__editor"
          ref={editorRef}
          tabIndex={-1}
        >
          <RestaurantForm
            key={
              editor.mode === 'create'
                ? 'create'
                : `edit-${editor.restaurant.id}`
            }
            restaurant={editor.restaurant}
            pending={pending}
            onSave={saveRestaurant}
            onCancel={closeEditor}
          />
        </div>
      )}

      {actionError && (
        <p className="admin-message admin-message--error" role="alert">
          {actionError}
        </p>
      )}

      {loading ? (
        <p className="admin-message" role="status">
          Завантажуємо заклади…
        </p>
      ) : loadError ? (
        <div className="admin-message admin-message--error" role="alert">
          <p>{loadError}</p>

          <button
            className="admin-button"
            type="button"
            onClick={reloadRestaurants}
          >
            Спробувати ще раз
          </button>
        </div>
      ) : (
        <div className="admin-card">
          <div className="admin-card__top">
            <h3 className="admin-card__title">Список закладів</h3>
            <div className="admin-search-box">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                id="admin-restaurant-search"
                type="search"
                aria-label="Пошук закладу"
                placeholder="Пошук за назвою або містом..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>

          <div className="admin-tabs" role="tablist" aria-label="Фільтр статусу закладів">
            {[
              { value: '', label: `Усі (${restaurants.length})` },
              { value: 'Pending', label: `Очікує перевірки (${pendingCount})` },
              { value: 'Active', label: `Опубліковано (${activeCount})` },
              { value: 'Inactive', label: `Деактивовано (${inactiveCount})` },
            ].map((tab) => (
              <button
                key={tab.value || 'all'}
                type="button"
                role="tab"
                aria-selected={status === tab.value}
                className={`admin-tab${status === tab.value ? ' admin-tab--active' : ''}`}
                onClick={() => setStatus(tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredRestaurants.length > 0 ? (
            <div className="admin-card__table-scroll">
              <table className="admin-table admin-table--inside-card">
                <thead>
                  <tr>
                    <th scope="col">Заклад</th>
                    <th scope="col">Місто та адреса</th>
                    <th scope="col">Статус</th>
                    <th scope="col">Остання дія</th>
                    <th scope="col" className="admin-table__col-right">Дії</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredRestaurants.map((restaurant) => {
                    const lastAction = formatSplitDate(restaurant.updatedAt || restaurant.createdAt);
                    return (
                      <tr
                        key={restaurant.id}
                        className="admin-table__row-clickable"
                        onClick={() => setHistoryRestaurant(restaurant)}
                      >
                        <th scope="row">
                          <div className="admin-place-cell">
                            <span className="admin-place-cell__icon" aria-hidden="true">🍽</span>
                            <span className="admin-table__name">{restaurant.name}</span>
                          </div>
                        </th>

                        <td>
                          <span className="admin-table__city">{restaurant.city || 'Місто не вказано'}</span>
                          <span className="admin-table__secondary">
                            {restaurant.address}
                          </span>
                        </td>

                        <td>
                          <span
                            className={`admin-status admin-status--dot admin-status--${restaurant.status.toLowerCase()}`}
                          >
                            {statusLabels[restaurant.status] || restaurant.status}
                          </span>
                        </td>

                        <td>
                          <span className="admin-table__date">{lastAction.date}</span>
                          {lastAction.time && (
                            <span className="admin-table__secondary">{lastAction.time}</span>
                          )}
                        </td>

                        <td className="admin-table__col-right" onClick={(event) => event.stopPropagation()}>
                          <button
                            className="admin-icon-btn"
                            type="button"
                            aria-label={`Дії для ${restaurant.name}`}
                            onClick={() => setHistoryRestaurant(restaurant)}
                          >
                            ⋯
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="admin-card__empty">
              <p>
                {restaurants.length === 0
                  ? 'Закладів поки немає. Додайте перший заклад.'
                  : 'За обраними умовами закладів не знайдено.'}
              </p>

              {(search || status) && (
                <button
                  className="admin-button"
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStatus('');
                  }}
                >
                  Скинути фільтри
                </button>
              )}
            </div>
          )}

          <div className="admin-card__footer" role="status">
            Показано {filteredRestaurants.length} з {restaurants.length} записів
          </div>
        </div>
      )}
      {decision && (
        <RestaurantModerationDialog
          restaurant={decision.restaurant}
          action={decision.action}
          onCancel={() => setDecision(null)}
          onSaved={handleModerated}
        />
      )}
    </section>
  );
}

export default AdminRestaurants;

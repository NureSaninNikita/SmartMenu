import { useEffect, useRef, useState } from 'react';
import adminService from '../../services/adminService';
import { apiErrorMessage } from '../../services/apiError';

const roleLabels = {
  RegisteredUser: 'Користувач',
  RestaurantAdmin: 'Адміністратор закладу',
  SystemAdmin: 'Системний адміністратор',
};

function AccountAssignment({ account, restaurants, disabled, onAssign }) {
  const [restaurantId, setRestaurantId] = useState('');

  const availableRestaurants = restaurants.filter(
    (restaurant) =>
      restaurant.status !== 'Inactive' &&
      !account.restaurantIds.includes(restaurant.id)
  );

  async function handleSubmit(event) {
    event.preventDefault();

    if (!restaurantId || disabled) return;

    const saved = await onAssign(account.id, restaurantId);

    if (saved) setRestaurantId('');
  }

  if (availableRestaurants.length === 0) {
    return (
      <p className="admin-table__secondary">
        Немає закладів для призначення.
      </p>
    );
  }

  return (
    <form className="admin-assignment" onSubmit={handleSubmit}>
      <label className="admin-form__field">
        <span>Призначити заклад</span>

        <select
          required
          disabled={disabled}
          value={restaurantId}
          onChange={(event) => setRestaurantId(event.target.value)}
        >
          <option value="">Обери заклад</option>

          {availableRestaurants.map((restaurant) => (
            <option key={restaurant.id} value={restaurant.id}>
              {restaurant.name} · ID {restaurant.id}
            </option>
          ))}
        </select>
      </label>

      <button
        className="admin-button"
        type="submit"
        disabled={disabled || !restaurantId}
      >
        Призначити
      </button>
    </form>
  );
}

function AdminAccounts({ currentUserId }) {
  const [page, setPage] = useState(1);
  const [accounts, setAccounts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [restaurants, setRestaurants] = useState([]);
  const [restaurantsLoading, setRestaurantsLoading] = useState(true);
  const [restaurantsError, setRestaurantsError] = useState('');
  const [restaurantsReloadKey, setRestaurantsReloadKey] = useState(0);

  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState('');
  const [message, setMessage] = useState('');
  const [assignmentUserId, setAssignmentUserId] = useState(null);
  const [search, setSearch] = useState('');

  const operationInProgress = useRef(false);

  useEffect(() => {
    let active = true;

    async function loadAccounts() {
      try {
        const result = await adminService.getUsers(page);

        if (active) {
          setAccounts(result);
          setLoadError('');
        }
      } catch (failure) {
        if (active) {
          setLoadError(
            apiErrorMessage(failure, 'Не вдалося завантажити акаунти.')
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAccounts();

    return () => {
      active = false;
    };
  }, [page, reloadKey]);

  useEffect(() => {
    let active = true;

    async function loadRestaurants() {
      try {
        const result = await adminService.getRestaurants();

        if (active) {
          setRestaurants(result);
          setRestaurantsError('');
        }
      } catch (failure) {
        if (active) {
          setRestaurantsError(
            apiErrorMessage(
              failure,
              'Не вдалося завантажити заклади для призначення.'
            )
          );
        }
      } finally {
        if (active) setRestaurantsLoading(false);
      }
    }

    loadRestaurants();

    return () => {
      active = false;
    };
  }, [restaurantsReloadKey]);

  async function perform(operation, successMessage) {
    if (operationInProgress.current) return false;

    operationInProgress.current = true;
    setPending(true);
    setActionError('');
    setMessage('');

    try {
      const updated = await operation();

      setAccounts((current) =>
        current
          ? {
              ...current,
              items: current.items.map((account) =>
                account.id === updated.id ? updated : account
              ),
            }
          : current
      );

      setMessage(successMessage);
      return true;
    } catch (failure) {
      setActionError(
        apiErrorMessage(failure, 'Не вдалося виконати дію.')
      );
      return false;
    } finally {
      operationInProgress.current = false;
      setPending(false);
    }
  }

  function changeActivity(account) {
    if (operationInProgress.current) return;

    const name =
      `${account.firstName} ${account.lastName}`.trim() ||
      account.email ||
      `ID ${account.id}`;

    const confirmed = window.confirm(
      account.isActive
        ? `Заблокувати акаунт «${name}»? Користувач втратить доступ до захищених дій.`
        : `Активувати акаунт «${name}»?`
    );

    if (!confirmed) return;

    perform(
      () => adminService.setUserActive(account.id, !account.isActive),
      account.isActive ? 'Акаунт заблоковано.' : 'Акаунт активовано.'
    );
  }

  async function assignRestaurant(userId, restaurantId) {
    const saved = await perform(
      () => adminService.assignRestaurant(userId, restaurantId),
      'Адміністратора закладу призначено.'
    );

    if (saved) setAssignmentUserId(null);

    return saved;
  }

  function removeAssignment(account, restaurantId) {
    if (operationInProgress.current) return;

    const restaurant = restaurants.find(
      (item) => item.id === restaurantId
    );

    const confirmed = window.confirm(
      `Скасувати призначення для закладу «${
        restaurant?.name || `ID ${restaurantId}`
      }»?`
    );

    if (!confirmed) return;

    perform(
      () => adminService.removeRestaurant(account.id, restaurantId),
      'Призначення адміністратора скасовано.'
    );
  }

  function movePage(nextPage) {
    if (pending || loading) return;

    setLoading(true);
    setLoadError('');
    setActionError('');
    setMessage('');
    setAssignmentUserId(null);
    setPage(nextPage);
  }

  function retryAccounts() {
    setLoading(true);
    setLoadError('');
    setReloadKey((current) => current + 1);
  }

  function retryRestaurants() {
    setRestaurantsLoading(true);
    setRestaurantsError('');
    setRestaurantsReloadKey((current) => current + 1);
  }

  const totalPages = accounts
    ? Math.max(1, Math.ceil(accounts.total / accounts.pageSize))
    : 1;

  const q = search.trim().toLocaleLowerCase('uk-UA');
  const visibleAccounts = (accounts?.items || []).filter((account) => {
    if (!q) return true;
    return [account.firstName, account.lastName, account.email]
      .some((val) => (val || '').toLocaleLowerCase('uk-UA').includes(q));
  });

  return (
    <section
      className="admin-section"
      aria-labelledby="admin-accounts-title"
    >
      <header className="admin-section__heading">
        <div>
          <h2 id="admin-accounts-title">Акаунти</h2>
          <p>
            Керуйте активністю акаунтів, призначайте ролі та прив’язуйте заклади.
          </p>
        </div>
      </header>

      {message && (
        <p className="admin-message admin-message--success" role="status">
          {message}
        </p>
      )}

      {actionError && (
        <p className="admin-message admin-message--error" role="alert">
          {actionError}
        </p>
      )}

      {restaurantsError && (
        <div className="admin-message admin-message--error" role="alert">
          <p>{restaurantsError}</p>

          <button
            className="admin-button"
            type="button"
            onClick={retryRestaurants}
            disabled={pending || restaurantsLoading}
          >
            Повторити завантаження закладів
          </button>
        </div>
      )}

      {loading ? (
        <p className="admin-message" role="status">
          Завантажуємо акаунти…
        </p>
      ) : loadError ? (
        <div className="admin-message admin-message--error" role="alert">
          <p>{loadError}</p>

          <button
            className="admin-button"
            type="button"
            onClick={retryAccounts}
          >
            Спробувати ще раз
          </button>
        </div>
      ) : accounts ? (
        <div className="admin-card">
          <div className="admin-card__top">
            <h3 className="admin-card__title">Список акаунтів</h3>
            <div className="admin-search-box">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="search"
                aria-label="Пошук акаунтів"
                placeholder="Пошук за ім'ям або ел. поштою..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>

          {visibleAccounts.length > 0 ? (
            <div className="admin-card__table-scroll">
              <table className="admin-table admin-table--inside-card">
                <thead>
                  <tr>
                    <th scope="col">Ім’я</th>
                    <th scope="col">Ел. пошта</th>
                    <th scope="col">Роль</th>
                    <th scope="col">Прив’язаний заклад</th>
                    <th scope="col">Активність</th>
                    <th scope="col">Дії</th>
                  </tr>
                </thead>

                <tbody>
                  {visibleAccounts.map((account) => {
                    const isCurrentUser =
                      String(account.id) === String(currentUserId);

                    const assignmentOpen =
                      assignmentUserId === account.id;

                    return (
                      <tr key={account.id}>
                        <th scope="row">
                          <div className="admin-account__name-row">
                            <span className="admin-table__name">
                              {`${account.firstName || ''} ${account.lastName || ''}`.trim() || `ID #${account.id}`}
                            </span>
                            {isCurrentUser && (
                              <span className="admin-account__self-badge">Ви</span>
                            )}
                          </div>
                        </th>

                        <td>
                          <span className="admin-table__email">
                            {account.email || 'Email не вказано'}
                          </span>
                        </td>

                        <td>
                          <span className="admin-table__role">
                            {roleLabels[account.role] || account.role}
                          </span>
                        </td>

                        <td>
                          <div className="admin-account__places">
                            {account.restaurantIds.length > 0 ? (
                              account.restaurantIds.map((restaurantId) => {
                                const restaurant = restaurants.find(
                                  (item) => item.id === restaurantId
                                );

                                return (
                                  <span
                                    className="admin-account__place"
                                    key={restaurantId}
                                  >
                                    <span>
                                      {restaurant?.name ||
                                        `Заклад #${restaurantId}`}
                                    </span>

                                    <button
                                      className="admin-account__remove"
                                      type="button"
                                      disabled={pending || isCurrentUser}
                                      aria-label={`Скасувати призначення для ${
                                        restaurant?.name ||
                                        `закладу ${restaurantId}`
                                      }`}
                                      onClick={() =>
                                        removeAssignment(
                                          account,
                                          restaurantId
                                        )
                                      }
                                    >
                                      ×
                                    </button>
                                  </span>
                                );
                              })
                            ) : (
                              <span className="admin-table__secondary">
                                Не прив’язано
                              </span>
                            )}
                          </div>

                          {assignmentOpen && (
                            <div
                              className="admin-account__assignment-panel"
                              id={`account-assignment-${account.id}`}
                            >
                              {restaurantsLoading ? (
                                <p
                                  className="admin-table__secondary"
                                  role="status"
                                >
                                  Завантажуємо заклади…
                                </p>
                              ) : restaurantsError ? (
                                <p className="admin-table__secondary">
                                  Список закладів недоступний.
                                  Повторіть завантаження вище.
                                </p>
                              ) : (
                                <AccountAssignment
                                  account={account}
                                  restaurants={restaurants}
                                  disabled={
                                    pending ||
                                    !account.isActive ||
                                    isCurrentUser
                                  }
                                  onAssign={assignRestaurant}
                                />
                              )}
                            </div>
                          )}
                        </td>

                        <td>
                          <div className="admin-switch-cell">
                            <button
                              type="button"
                              className={`admin-switch${account.isActive ? ' admin-switch--on' : ''}`}
                              disabled={pending || isCurrentUser}
                              aria-label={account.isActive ? 'Заблокувати' : 'Активувати'}
                              title={
                                isCurrentUser
                                  ? 'Власний акаунт заблокувати не можна'
                                  : account.isActive
                                    ? 'Заблокувати акаунт'
                                    : 'Активувати акаунт'
                              }
                              onClick={() => changeActivity(account)}
                            >
                              <span className="admin-switch__thumb" />
                            </button>
                            <span className={`admin-switch__label${account.isActive ? '' : ' admin-switch__label--off'}`}>
                              {account.isActive ? 'Активний' : 'Заблокований'}
                            </span>
                          </div>
                        </td>

                        <td>
                          <div className="admin-table__actions">
                            {account.role !== 'SystemAdmin' && (
                              <button
                                className="admin-link-action"
                                type="button"
                                aria-label={assignmentOpen ? 'Закрити' : '+ Заклад'}
                                disabled={
                                  pending ||
                                  !account.isActive ||
                                  isCurrentUser
                                }
                                aria-expanded={assignmentOpen}
                                aria-controls={
                                  assignmentOpen
                                    ? `account-assignment-${account.id}`
                                    : undefined
                                }
                                onClick={() =>
                                  setAssignmentUserId((current) =>
                                    current === account.id
                                      ? null
                                      : account.id
                                  )
                                }
                              >
                                {assignmentOpen ? 'Закрити' : 'Призначити роль'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="admin-card__empty">
              На цій сторінці акаунтів не знайдено.
            </div>
          )}

          <div className="admin-card__footer admin-card__footer--split">
            <span>Показано {visibleAccounts.length} з {accounts.total} записів</span>

            {totalPages > 1 && (
              <nav
                className="admin-pagination admin-pagination--inline"
                aria-label="Сторінки акаунтів"
              >
                <button
                  className="admin-button admin-button--sm"
                  type="button"
                  disabled={pending || page <= 1}
                  onClick={() => movePage(page - 1)}
                >
                  Назад
                </button>

                <span>
                  Сторінка {page} із {totalPages}
                </span>

                <button
                  className="admin-button admin-button--sm"
                  type="button"
                  disabled={pending || page >= totalPages}
                  onClick={() => movePage(page + 1)}
                >
                  Далі
                </button>
              </nav>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default AdminAccounts;
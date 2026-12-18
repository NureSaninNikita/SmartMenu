import { useEffect, useState } from 'react';
import restaurantModerationService from '../../services/restaurantModerationService';
import { apiErrorMessage } from '../../services/apiError';

const actionLabels = {
  Publish: 'Публікація',
  ReturnToPending: 'Повернення на перевірку',
  Deactivate: 'Деактивація',
};

const statusLabels = {
  Active: 'Активний',
  Pending: 'Очікує перевірки',
  Inactive: 'Неактивний',
};

const dateFormatter = new Intl.DateTimeFormat('uk-UA', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function RestaurantModerationHistory({ restaurant, onClose }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    restaurantModerationService
      .getHistory(restaurant.id, controller.signal)
      .then((result) => {
        if (active) setItems(result);
      })
      .catch((failure) => {
        if (active && !controller.signal.aborted) {
          setError(
            apiErrorMessage(failure, 'Не вдалося завантажити журнал.'),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [restaurant.id, attempt]);

  return (
    <section className="admin-editor" style={{ marginBottom: 20 }}>
      <div className="admin-section__heading">
        <div>
          <h2>Журнал модерації</h2>
          <p>{restaurant.name}</p>
        </div>

        <button
          className="admin-button"
          type="button"
          onClick={onClose}
        >
          Закрити журнал
        </button>
      </div>

      {loading ? (
        <p role="status">Завантажуємо журнал…</p>
      ) : error ? (
        <div className="admin-message admin-message--error" role="alert">
          <p>{error}</p>
          <button
            className="admin-button"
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
      ) : items.length === 0 ? (
        <p className="admin-message">Рішень модерації поки немає.</p>
      ) : (
        <div className="admin-table-wrapper" style={{ maxHeight: 'none' }}>
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Дата й модератор</th>
                <th scope="col">Дія</th>
                <th scope="col">Зміна статусу</th>
                <th scope="col">Причина</th>
              </tr>
            </thead>

            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    {dateFormatter.format(new Date(item.createdAt))}
                    <span className="admin-table__secondary">
                      {item.moderatorName}
                    </span>
                  </td>

                  <td>{actionLabels[item.action] || item.action}</td>

                  <td>
                    {statusLabels[item.previousStatus] || item.previousStatus}
                    {' → '}
                    {statusLabels[item.newStatus] || item.newStatus}
                  </td>

                  <td style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                    {item.reason || 'Не вказана'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default RestaurantModerationHistory;
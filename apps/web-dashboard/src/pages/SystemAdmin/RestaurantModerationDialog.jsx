import { useRef, useState } from 'react';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import restaurantModerationService from '../../services/restaurantModerationService';
import { apiErrorMessage } from '../../services/apiError';

const actions = {
  Publish: {
    title: 'Опублікувати заклад',
    button: 'Опублікувати',
    description: 'Заклад стане доступним для гостей.',
  },
  ReturnToPending: {
    title: 'Повернути заклад на перевірку',
    button: 'На перевірку',
    description: 'Заклад очікуватиме перевірки та стане недоступним для гостей.',
  },
  Deactivate: {
    title: 'Деактивувати заклад',
    button: 'Деактивувати',
    description:
      'Заклад стане недоступним для гостей. Меню, оцінки та відгуки збережуться.',
  },
};

function RestaurantModerationDialog({
  restaurant,
  action,
  onCancel,
  onSaved,
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const operationRef = useRef(false);
  const reasonRef = useRef(null);

  const settings = actions[action];
  const reasonRequired = action !== 'Publish';

  async function confirm() {
    if (operationRef.current) return;

    if (reasonRequired && !reason.trim()) {
      setError('Вкажіть причину рішення.');
      reasonRef.current?.focus();
      return;
    }

    operationRef.current = true;
    setBusy(true);
    setError('');

    let updated;

    try {
      updated = await restaurantModerationService.decide(
        restaurant.id,
        action,
        reason,
      );
    } catch (failure) {
      setError(
        apiErrorMessage(failure, 'Не вдалося зберегти рішення. Спробуйте ще раз.'),
      );
    } finally {
      operationRef.current = false;
      setBusy(false);
    }

    if (updated) onSaved(updated);
  }

  return (
    <ConfirmDialog
      title={`${settings.title} «${restaurant.name}»?`}
      confirmLabel={settings.button}
      pendingLabel="Зберігаємо…"
      danger={action !== 'Publish'}
      busy={busy}
      error={error}
      onConfirm={confirm}
      onCancel={() => {
        if (!operationRef.current) onCancel();
      }}
    >
      <p>{settings.description}</p>

      <label
        className="admin-form__field"
        style={{ marginTop: 18 }}
      >
        {reasonRequired ? 'Причина рішення *' : 'Коментар до рішення'}
        <textarea
          ref={reasonRef}
          rows={4}
          maxLength={1000}
          required={reasonRequired}
          disabled={busy}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
    </ConfirmDialog>
  );
}

export default RestaurantModerationDialog;
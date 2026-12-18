import { useRef, useState } from 'react';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import reviewModerationService from '../../services/reviewModerationService';
import { apiErrorMessage } from '../../services/apiError';

const actions = {
  Hide: {
    title: 'Приховати відгук?',
    button: 'Приховати',
    description:
      'Відгук зникне з публічного списку. Його можна буде відновити.',
  },
  Restore: {
    title: 'Відновити відгук?',
    button: 'Відновити',
    description: 'Відгук знову відображатиметься у публічному списку.',
  },
  Remove: {
    title: 'Видалити відгук?',
    button: 'Видалити',
    description:
      'Відгук буде видалено з публічного списку без можливості відновлення.',
  },
};

function ReviewModerationDialog({ review, action, onCancel, onSaved }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const operationRef = useRef(false);
  const reasonRef = useRef(null);

  const settings = actions[action];
  const reasonRequired = action !== 'Restore';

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
      updated = await reviewModerationService.moderate(
        review.id,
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

    if (updated) {
      onSaved(updated);
    }
  }

  return (
    <ConfirmDialog
      title={settings.title}
      confirmLabel={settings.button}
      pendingLabel="Зберігаємо…"
      danger={action !== 'Restore'}
      busy={busy}
      error={error}
      onConfirm={confirm}
      onCancel={() => {
        if (!operationRef.current) onCancel();
      }}
    >
      <p>{settings.description}</p>
      <p>Оцінка страви не зміниться.</p>

      <blockquote className="admin-reviews__quote">
        {review.text}
      </blockquote>

      <label className="admin-form__field admin-reviews__reason">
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

export default ReviewModerationDialog;
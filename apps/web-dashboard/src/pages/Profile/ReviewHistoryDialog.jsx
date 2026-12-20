import { useId, useRef, useState } from 'react';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import reviewService from '../../services/reviewService';
import dishRatingService from '../../services/dishRatingService';
import { apiErrorMessage } from '../../services/apiError';

const MAX_REVIEW_LENGTH = 2000;

export default function ReviewHistoryDialog({
  kind, review, onCancel, onSaved, onDeleted, onPatched,
}) {
  const [text, setText] = useState(review.text);
  const [rating, setRating] = useState(review.rating == null ? '' : String(review.rating));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saved = useRef({ text: review.text, rating: review.rating });
  const changed = useRef(false);
  const pending = useRef(false);
  const textId = useId();
  const ratingId = useId();
  const ratingHintId = useId();
  const editing = kind === 'edit';
  const canRate = review.dishId != null && !review.isArchived && Boolean(review.targetUrl);

  function cancel() {
    if (!pending.current) {
      onCancel(changed.current ? 'Частину змін збережено.' : '');
    }
  }

  async function confirm() {
    if (pending.current) return;

    const trimmed = text.trim();
    const value = rating === '' ? null : Number(rating);

    if (editing) {
      if (!trimmed || trimmed.length > MAX_REVIEW_LENGTH) {
        setError(!trimmed ? 'Вкажіть текст відгуку.' : 'Відгук не може перевищувати 2000 символів.');
        return;
      }
      if (canRate && ((value == null && saved.current.rating != null)
        || (value != null && (!Number.isInteger(value) || value < 1 || value > 5)))) {
        setError('Вкажіть цілу оцінку від 1 до 5.');
        return;
      }
    }

    pending.current = true;
    setBusy(true);
    setError('');

    try {
      if (!editing) {
        await reviewService.deleteReview(review.id);
        onDeleted();
        return;
      }

      if (trimmed !== saved.current.text) {
        const updated = await reviewService.updateReview(review.id, trimmed);
        saved.current.text = updated.text;
        changed.current = true;
        onPatched({ id: review.id, text: updated.text, editedAt: updated.editedAt });
      }

      if (canRate && value != null && value !== saved.current.rating) {
        const updated = await dishRatingService.setMine(review.dishId, value);
        saved.current.rating = updated.value;
        changed.current = true;
        onPatched({ id: review.id, dishId: review.dishId, rating: updated.value });
      }

      onSaved();
    } catch (failure) {
      const prefix = editing
        ? changed.current
          ? 'Частину змін збережено. Решту не вдалося зберегти.'
          : 'Не вдалося зберегти зміни у відгуку.'
        : 'Не вдалося видалити відгук.';
      setError(`${prefix} ${apiErrorMessage(failure, 'Спробуйте ще раз.')}`);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      title={editing ? 'Редагувати відгук' : 'Видалити відгук?'}
      confirmLabel={editing ? 'Зберегти відгук' : 'Видалити відгук'}
      pendingLabel={editing ? 'Збереження…' : 'Видалення…'}
      busy={busy}
      error={error}
      onConfirm={confirm}
      onCancel={cancel}
    >
      <p>{review.targetName}</p>
      {editing ? (
        <div className="review-history-fields">
          {review.dishId != null && (
            <div className="review-history-rating-field">
              <label htmlFor={ratingId}>Оцінка від 1 до 5</label>
              <input id={ratingId} type="number" min="1" max="5" step="1"
                value={rating}
                disabled={busy || !canRate}
                aria-describedby={!canRate ? ratingHintId : undefined}
                onChange={(event) => {
                  setRating(event.target.value);
                  setError('');
                }} />
              {!canRate && <small id={ratingHintId}>Оцінку недоступної страви не можна змінити.</small>}
            </div>
          )}
          <label htmlFor={textId}>
            Текст відгуку
            <textarea id={textId} rows={4} maxLength={MAX_REVIEW_LENGTH} value={text}
              disabled={busy} onChange={(event) => {
                setText(event.target.value);
                setError('');
              }} />
          </label>
        </div>
      ) : (
        <p>Відгук зникне з історії та зі сторінки страви або закладу. Оцінка залишиться без змін.</p>
      )}
    </ConfirmDialog>
  );
}

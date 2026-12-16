import { useEffect, useId, useRef } from 'react';
import './ConfirmDialog.css';

function ConfirmDialog({
  title,
  children,
  confirmLabel = 'Підтвердити',
  cancelLabel = 'Скасувати',
  pendingLabel = 'Зачекайте…',
  busy = false,
  error = '',
  danger = false,
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;

    dialog.showModal();
    cancelRef.current?.focus();

    return () => {
      dialog.close();

      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, []);

  function handleCancel(event) {
    event.preventDefault();

    if (!busy) {
      onCancel();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={handleCancel}
    >
      <div className="confirm-dialog__content" aria-busy={busy}>
        <h2 className="confirm-dialog__title" id={titleId}>
          {title}
        </h2>

        <div className="confirm-dialog__description" id={descriptionId}>
          {children}
        </div>

        {error && (
          <p className="confirm-dialog__error" role="alert">
            {error}
          </p>
        )}

        <div className="confirm-dialog__actions">
          <button
            ref={cancelRef}
            className="confirm-dialog__button"
            type="button"
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>

          <button
            className={`confirm-dialog__button ${
              danger
                ? 'confirm-dialog__button--danger'
                : 'confirm-dialog__button--primary'
            }`}
            type="button"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

export default ConfirmDialog;